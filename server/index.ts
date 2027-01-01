import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  NetworkInfo,
  ServerToClientEvents,
} from '../shared/types.js';
import { RoomManager } from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PERSIST_ROOMS = process.env.PERSIST_ROOMS !== 'false';
const DATA_PATH = path.resolve(process.cwd(), '.data/rooms.json');

const roomManager = new RoomManager({
  persistPath: PERSIST_ROOMS ? DATA_PATH : null,
});

function detectLanIp(): string | null {
  const interfaces = os.networkInterfaces();
  const candidates: Array<{ name: string; address: string; priority: number }> = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      let priority = 1;
      if (addr.address.startsWith('192.168.')) priority = 4;
      else if (addr.address.startsWith('10.')) priority = 3;
      else if (addr.address.startsWith('172.')) priority = 2;
      if (/^(en0|wlan0|wlp)/i.test(name)) priority += 2;
      candidates.push({ name, address: addr.address, priority });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0]?.address ?? null;
}

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: roomManager.getRoomCount(), timestamp: Date.now() });
});

app.get('/api/network-info', (req, res) => {
  const lanIp = detectLanIp();
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto || req.protocol || 'http';
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const hostHeader = forwardedHost || req.headers.host || `localhost:${PORT}`;

  const queryPort = typeof req.query.port === 'string' && /^\d+$/.test(req.query.port)
    ? Number(req.query.port)
    : null;
  const hostPortMatch = hostHeader.match(/:(\d+)$/);
  const effectivePort = queryPort ?? (hostPortMatch ? Number(hostPortMatch[1]) : PORT);

  const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])/i.test(hostHeader);
  let lanOrigin: string;
  if (lanIp && isLocalHost) {
    const portPart =
      (protocol === 'http' && effectivePort === 80) ||
      (protocol === 'https' && effectivePort === 443)
        ? ''
        : `:${effectivePort}`;
    lanOrigin = `${protocol}://${lanIp}${portPart}`;
  } else {
    lanOrigin = `${protocol}://${hostHeader}`;
  }

  const info: NetworkInfo = {
    lanIp,
    lanOrigin,
    port: effectivePort,
  };
  res.json(info);
});

// Serve built client assets in production
const clientDistCandidates = [
  path.resolve(__dirname, '../../client'), // dist/server/server/index.js -> dist/client
  path.resolve(process.cwd(), 'dist/client'),
];
const clientDist = clientDistCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (clientDist) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
      return next();
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: true,
    credentials: true,
  },
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

function broadcastRoomState(code: string): void {
  const connected = roomManager.getConnectedSockets(code);
  for (const { socketId, playerId } of connected) {
    const state = roomManager.getSanitizedStateForPlayer(code, playerId);
    if (state) {
      io.to(socketId).emit('room:state', state);
    }
  }
}

io.on('connection', (socket) => {
  socket.on('room:create', ({ name, avatar }, ack) => {
    const res = roomManager.createRoom(name, avatar, socket.id);
    if (!res.ok) return ack(res);
    const state = roomManager.getSanitizedStateForPlayer(res.code, res.playerId);
    if (!state) return ack({ ok: false, error: 'Raum konnte nicht geladen werden.' });
    ack({
      ok: true,
      code: res.code,
      playerId: res.playerId,
      playerToken: res.playerToken,
      state,
    });
  });

  socket.on('room:join', ({ code, name, avatar }, ack) => {
    const res = roomManager.joinRoom(code, name, avatar, socket.id);
    if (!res.ok) return ack(res);
    const state = roomManager.getSanitizedStateForPlayer(res.code, res.playerId);
    if (!state) return ack({ ok: false, error: 'Raum konnte nicht geladen werden.' });
    broadcastRoomState(res.code);
    ack({
      ok: true,
      code: res.code,
      playerId: res.playerId,
      playerToken: res.playerToken,
      state,
    });
  });

  socket.on('room:rejoin', ({ code, playerToken }, ack) => {
    const res = roomManager.rejoinRoom(code, playerToken, socket.id);
    if (!res.ok) return ack(res);
    const state = roomManager.getSanitizedStateForPlayer(res.code, res.playerId);
    if (!state) return ack({ ok: false, error: 'Raum konnte nicht geladen werden.' });
    broadcastRoomState(res.code);
    ack({ ok: true, code: res.code, playerId: res.playerId, state });
  });

  socket.on('room:sync', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht in einem Raum.' });
    const state = roomManager.getSanitizedStateForPlayer(binding.code, binding.playerId);
    if (!state) return ack?.({ ok: false, error: 'Raum nicht gefunden.' });
    socket.emit('room:state', state);
    ack?.({ ok: true, state });
  });

  socket.on('room:leave', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: true });
    const res = roomManager.leaveRoom(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('room:updateSettings', (payload, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.updateSettings(binding.code, binding.playerId, payload);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('room:removePlayer', ({ targetPlayerId }, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.removePlayer(binding.code, binding.playerId, targetPlayerId);
    if (!res.ok) return ack?.(res);
    if (res.kickedSocketId) {
      io.to(res.kickedSocketId).emit('room:kicked', {
        reason: 'Du wurdest von der Spielleitung aus dem Raum entfernt.',
      });
    }
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('room:transferHost', ({ targetPlayerId }, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.transferHost(binding.code, binding.playerId, targetPlayerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('room:claimHost', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.claimHost(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('game:start', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.startGame(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('game:setQuestion', ({ text }, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.setQuestionText(binding.code, binding.playerId, text);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('round:submitAnswer', ({ rawAnswer }, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.submitAnswer(binding.code, binding.playerId, rawAnswer);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('round:placeCard', ({ targetPlayerId }, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.placeCard(binding.code, binding.playerId, targetPlayerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('round:setReady', ({ ready }, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.setPlayerReady(binding.code, binding.playerId, ready);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('round:advance', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.advancePhase(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('round:commitEvaluation', (payload, ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.commitEvaluation(binding.code, binding.playerId, payload);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('round:reopenEvaluation', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.reopenEvaluation(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('game:nextRound', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.nextRound(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('game:end', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.endGame(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('game:restart', (ack) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return ack?.({ ok: false, error: 'Nicht verbunden.' });
    const res = roomManager.restartGame(binding.code, binding.playerId);
    if (!res.ok) return ack?.(res);
    broadcastRoomState(binding.code);
    ack?.({ ok: true });
  });

  socket.on('disconnect', () => {
    const binding = roomManager.disconnectSocket(socket.id);
    if (binding) {
      broadcastRoomState(binding.code);
    }
  });
});

// Prune stale rooms once an hour
setInterval(() => {
  roomManager.pruneExpired();
}, 60 * 60 * 1000).unref();

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = detectLanIp();
  console.log('');
  console.log('🃏 Arschkarte Server läuft!');
  console.log(`   Lokal: http://localhost:${PORT}`);
  if (lanIp) {
    console.log(`   WLAN:  http://${lanIp}:${PORT}`);
  }
  console.log('');
});

function gracefulShutdown() {
  roomManager.flushToDisk();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

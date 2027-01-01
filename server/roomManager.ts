import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseGermanNumber } from '../shared/numberParser.js';
import {
  checkGameEnd,
  computeAwards,
  computeLeaderboard,
  evaluateRound,
} from '../shared/scoring.js';
import type {
  ClientRoomState,
  ManualOverrides,
  Player,
  RoomPhase,
  RoomSettings,
  RoundResult,
  RoundState,
  RoundSubmission,
  SanitizedSubmission,
} from '../shared/types.js';
import {
  canPlaceCardOnTarget,
  generateRoomCode,
  normalizePlayerName,
  normalizeRoomCode,
  pickPlayerColor,
  pickUnusedAvatar,
  sanitizeEndCondition,
} from '../shared/validation.js';

export interface StoredPlayer extends Player {
  token: string;
  socketId: string | null;
}

export interface Room {
  code: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: StoredPlayer[];
  currentRound: RoundState | null;
  history: RoundResult[];
  gameStartedAt: number | null;
  endsAtTimestamp: number | null;
  endReason: string | null;
  createdAt: number;
  updatedAt: number;
}

export type RoomError = { ok: false; error: string };
export type RoomSuccess<T = object> = { ok: true } & T;
export type RoomResult<T = object> = RoomSuccess<T> | RoomError;

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const CLAIM_HOST_AFTER_DISCONNECT_MS = 60 * 1000;
const DEFAULT_SETTINGS: RoomSettings = {
  variant: 'blind',
  answerMode: 'digital',
  hostPlays: true,
  endCondition: { type: 'free' },
};

export interface RoomManagerOptions {
  persistPath?: string | null;
  now?: () => number;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketIndex = new Map<string, { code: string; playerId: string }>();
  private persistPath: string | null;
  private saveTimer: NodeJS.Timeout | null = null;
  private nowFn: () => number;

  constructor(options: RoomManagerOptions = {}) {
    this.persistPath = options.persistPath ?? null;
    this.nowFn = options.now ?? (() => Date.now());
    if (this.persistPath) {
      this.loadFromDisk();
    }
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(normalizeRoomCode(code));
  }

  getSocketBinding(socketId: string): { code: string; playerId: string } | undefined {
    return this.socketIndex.get(socketId);
  }

  getConnectedSockets(code: string): Array<{ socketId: string; playerId: string }> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return [];
    const list: Array<{ socketId: string; playerId: string }> = [];
    for (const p of room.players) {
      if (p.connected && p.socketId) {
        list.push({ socketId: p.socketId, playerId: p.id });
      }
    }
    return list;
  }

  private generateUniqueCode(): string {
    for (let i = 0; i < 40; i++) {
      const code = generateRoomCode(4);
      if (!this.rooms.has(code)) return code;
    }
    return generateRoomCode(5);
  }

  private touch(room: Room): void {
    room.updatedAt = this.nowFn();
    this.schedulePersist();
  }

  private schedulePersist(): void {
    if (!this.persistPath) return;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushToDisk();
    }, 300);
  }

  flushToDisk(): void {
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      fs.mkdirSync(dir, { recursive: true });
      const data = Array.from(this.rooms.values());
      const tmp = `${this.persistPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      fs.renameSync(tmp, this.persistPath);
    } catch (err) {
      console.error('Failed to persist rooms:', err);
    }
  }

  private loadFromDisk(): void {
    if (!this.persistPath || !fs.existsSync(this.persistPath)) return;
    try {
      const raw = fs.readFileSync(this.persistPath, 'utf8');
      const parsed = JSON.parse(raw) as Room[];
      const cutoff = this.nowFn() - ROOM_TTL_MS;
      for (const room of parsed) {
        if (!room || !room.code || room.updatedAt < cutoff) continue;
        // On server restart, nobody has an active socket yet
        for (const p of room.players) {
          p.connected = false;
          p.socketId = null;
          p.disconnectedAt = p.disconnectedAt ?? this.nowFn();
        }
        this.rooms.set(room.code, room);
      }
    } catch (err) {
      console.error('Failed to load persisted rooms:', err);
    }
  }

  pruneExpired(): number {
    const cutoff = this.nowFn() - ROOM_TTL_MS;
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      if (room.updatedAt < cutoff) {
        for (const p of room.players) {
          if (p.socketId) this.socketIndex.delete(p.socketId);
        }
        this.rooms.delete(code);
        removed += 1;
      }
    }
    if (removed > 0) this.schedulePersist();
    return removed;
  }

  private createEmptySubmission(): RoundSubmission {
    return {
      rawAnswer: null,
      parsedNumeric: null,
      cardTargetPlayerId: null,
      isReady: false,
      submittedAt: this.nowFn(),
    };
  }

  private findPlayer(room: Room, playerId: string): StoredPlayer | undefined {
    return room.players.find((p) => p.id === playerId);
  }

  private ensureHost(room: Room, playerId: string): StoredPlayer | null {
    const p = this.findPlayer(room, playerId);
    if (!p || !p.isHost) return null;
    return p;
  }

  createRoom(
    hostName: string,
    avatar: string,
    socketId: string | null,
  ): RoomResult<{ code: string; playerId: string; playerToken: string; room: Room }> {
    const name = normalizePlayerName(hostName);
    if (!name) {
      return { ok: false, error: 'Bitte gib deinen Namen ein.' };
    }

    const code = this.generateUniqueCode();
    const playerId = crypto.randomUUID();
    const playerToken = crypto.randomUUID();
    const now = this.nowFn();

    const host: StoredPlayer = {
      id: playerId,
      token: playerToken,
      socketId,
      name,
      avatar: avatar?.trim() || '🦊',
      color: pickPlayerColor(0),
      isHost: true,
      isPlaying: true,
      connected: socketId !== null,
      joinedAt: now,
      disconnectedAt: null,
    };

    const room: Room = {
      code,
      phase: 'lobby',
      settings: { ...DEFAULT_SETTINGS, endCondition: { ...DEFAULT_SETTINGS.endCondition } },
      players: [host],
      currentRound: null,
      history: [],
      gameStartedAt: null,
      endsAtTimestamp: null,
      endReason: null,
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(code, room);
    if (socketId) {
      this.detachSocket(socketId);
      this.socketIndex.set(socketId, { code, playerId });
    }
    this.touch(room);
    return { ok: true, code, playerId, playerToken, room };
  }

  joinRoom(
    rawCode: string,
    rawName: string,
    avatar: string,
    socketId: string | null,
  ): RoomResult<{ code: string; playerId: string; playerToken: string; room: Room }> {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Raum „${code}“ wurde nicht gefunden.` };
    }

    const name = normalizePlayerName(rawName);
    if (!name) {
      return { ok: false, error: 'Bitte gib deinen Namen ein.' };
    }

    if (room.players.length >= 16) {
      return { ok: false, error: 'Dieser Raum ist bereits voll (max. 16 Spieler).' };
    }

    const nameTaken = room.players.some(
      (p) => p.name.toLowerCase() === name.toLowerCase(),
    );
    if (nameTaken) {
      return { ok: false, error: `Der Name „${name}“ ist im Raum schon vergeben.` };
    }

    const usedAvatars = new Set(room.players.map((p) => p.avatar));
    const chosenAvatar =
      avatar && avatar.trim() && !usedAvatars.has(avatar.trim())
        ? avatar.trim()
        : pickUnusedAvatar(usedAvatars);

    const playerId = crypto.randomUUID();
    const playerToken = crypto.randomUUID();
    const now = this.nowFn();

    const player: StoredPlayer = {
      id: playerId,
      token: playerToken,
      socketId,
      name,
      avatar: chosenAvatar,
      color: pickPlayerColor(room.players.length),
      isHost: false,
      isPlaying: true,
      connected: socketId !== null,
      joinedAt: now,
      disconnectedAt: null,
    };

    room.players.push(player);

    // Latecomers joining during an initial collection phase can jump right into this round!
    if (
      room.currentRound &&
      (room.phase === 'collect_v1' || room.phase === 'collect_answers_v2')
    ) {
      room.currentRound.participantIds.push(playerId);
      room.currentRound.submissions[playerId] = this.createEmptySubmission();
    }

    if (socketId) {
      this.detachSocket(socketId);
      this.socketIndex.set(socketId, { code, playerId });
    }
    this.touch(room);
    return { ok: true, code, playerId, playerToken, room };
  }

  rejoinRoom(
    rawCode: string,
    playerToken: string,
    socketId: string | null,
  ): RoomResult<{ code: string; playerId: string; room: Room }> {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Der Raum existiert nicht mehr.' };
    }

    const player = room.players.find((p) => p.token === playerToken);
    if (!player) {
      return { ok: false, error: 'Deine Sitzung ist nicht mehr gültig.' };
    }

    if (player.socketId && player.socketId !== socketId) {
      this.socketIndex.delete(player.socketId);
    }
    if (socketId) {
      this.detachSocket(socketId);
      this.socketIndex.set(socketId, { code, playerId: player.id });
    }

    player.socketId = socketId;
    player.connected = socketId !== null;
    player.disconnectedAt = null;
    this.touch(room);
    return { ok: true, code, playerId: player.id, room };
  }

  private detachSocket(socketId: string): void {
    const existing = this.socketIndex.get(socketId);
    if (!existing) return;
    const room = this.rooms.get(existing.code);
    if (room) {
      const player = this.findPlayer(room, existing.playerId);
      if (player && player.socketId === socketId) {
        player.socketId = null;
        player.connected = false;
        player.disconnectedAt = this.nowFn();
        this.touch(room);
      }
    }
    this.socketIndex.delete(socketId);
  }

  disconnectSocket(socketId: string): { code: string; playerId: string } | null {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return null;
    this.socketIndex.delete(socketId);
    const room = this.rooms.get(binding.code);
    if (!room) return null;
    const player = this.findPlayer(room, binding.playerId);
    if (player && player.socketId === socketId) {
      player.socketId = null;
      player.connected = false;
      player.disconnectedAt = this.nowFn();
      this.touch(room);
    }
    return binding;
  }

  leaveRoom(code: string, playerId: string): RoomResult<{ code: string }> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    const player = this.findPlayer(room, playerId);
    if (!player) return { ok: false, error: 'Spieler nicht gefunden.' };

    if (player.socketId) {
      this.socketIndex.delete(player.socketId);
    }

    // In lobby, remove completely. Mid-game, mark disconnected & keep history intact.
    if (room.phase === 'lobby') {
      room.players = room.players.filter((p) => p.id !== playerId);
      if (player.isHost && room.players.length > 0) {
        room.players[0].isHost = true;
      }
    } else {
      player.socketId = null;
      player.connected = false;
      player.disconnectedAt = this.nowFn();
      if (player.isHost) {
        const nextConnected = room.players.find((p) => p.id !== playerId && p.connected);
        if (nextConnected) {
          player.isHost = false;
          nextConnected.isHost = true;
        }
      }
    }

    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      this.schedulePersist();
    } else {
      this.touch(room);
    }
    return { ok: true, code: room.code };
  }

  updateSettings(
    code: string,
    hostId: string,
    partial: Partial<RoomSettings>,
  ): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf Einstellungen ändern.' };
    }

    const canEditCore = room.phase === 'lobby' || room.phase === 'round_result';
    if (!canEditCore) {
      return { ok: false, error: 'Einstellungen können nur in der Lobby oder zwischen Runden geändert werden.' };
    }

    if (partial.variant === 'blind' || partial.variant === 'open') {
      room.settings.variant = partial.variant;
    }
    if (partial.answerMode === 'digital' || partial.answerMode === 'cards_only') {
      room.settings.answerMode = partial.answerMode;
    }
    if (typeof partial.hostPlays === 'boolean') {
      room.settings.hostPlays = partial.hostPlays;
      const host = room.players.find((p) => p.isHost);
      if (host) {
        host.isPlaying = partial.hostPlays;
      }
    }
    if (partial.endCondition !== undefined) {
      room.settings.endCondition = sanitizeEndCondition(partial.endCondition);
    }

    this.touch(room);
    return { ok: true };
  }

  removePlayer(
    code: string,
    hostId: string,
    targetPlayerId: string,
  ): RoomResult<{ kickedSocketId: string | null }> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf Spieler entfernen.' };
    }
    if (hostId === targetPlayerId) {
      return { ok: false, error: 'Du kannst dich nicht selbst entfernen.' };
    }

    const target = this.findPlayer(room, targetPlayerId);
    if (!target) return { ok: false, error: 'Spieler nicht gefunden.' };

    const kickedSocketId = target.socketId;
    if (kickedSocketId) this.socketIndex.delete(kickedSocketId);

    room.players = room.players.filter((p) => p.id !== targetPlayerId);
    if (room.currentRound) {
      room.currentRound.participantIds = room.currentRound.participantIds.filter(
        (id) => id !== targetPlayerId,
      );
      delete room.currentRound.submissions[targetPlayerId];
      for (const sub of Object.values(room.currentRound.submissions)) {
        if (sub.cardTargetPlayerId === targetPlayerId) {
          sub.cardTargetPlayerId = null;
          sub.isReady = false;
        }
      }
    }

    this.touch(room);
    return { ok: true, kickedSocketId };
  }

  transferHost(code: string, requesterId: string, targetPlayerId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    const requester = this.ensureHost(room, requesterId);
    if (!requester) {
      return { ok: false, error: 'Nur die aktuelle Spielleitung kann die Rolle übergeben.' };
    }
    const target = this.findPlayer(room, targetPlayerId);
    if (!target) return { ok: false, error: 'Spieler nicht gefunden.' };

    // Keep previous host playing if they were moderating; follow hostPlays flag for new host
    requester.isHost = false;
    requester.isPlaying = true;
    target.isHost = true;
    target.isPlaying = room.settings.hostPlays;
    this.touch(room);
    return { ok: true };
  }

  claimHost(code: string, requesterId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    const requester = this.findPlayer(room, requesterId);
    if (!requester) return { ok: false, error: 'Spieler nicht gefunden.' };

    const currentHost = room.players.find((p) => p.isHost);
    if (currentHost) {
      const disconnectedLongEnough =
        !currentHost.connected &&
        currentHost.disconnectedAt !== null &&
        this.nowFn() - currentHost.disconnectedAt >= CLAIM_HOST_AFTER_DISCONNECT_MS;
      if (!disconnectedLongEnough) {
        return {
          ok: false,
          error: 'Die Spielleitung kann erst übernommen werden, wenn der Host über 60 Sekunden offline ist.',
        };
      }
      currentHost.isHost = false;
    }

    requester.isHost = true;
    requester.isPlaying = room.settings.hostPlays;
    this.touch(room);
    return { ok: true };
  }

  private getInitialPhaseForSettings(settings: RoomSettings): RoomPhase {
    if (settings.variant === 'blind') return 'collect_v1';
    return settings.answerMode === 'digital' ? 'collect_answers_v2' : 'place_cards_v2';
  }

  private initNewRound(room: Room, roundNumber: number): void {
    const participantIds = room.players
      .filter((p) => p.isPlaying)
      .map((p) => p.id);

    const submissions: Record<string, RoundSubmission> = {};
    for (const pid of participantIds) {
      submissions[pid] = this.createEmptySubmission();
    }

    room.currentRound = {
      roundNumber,
      questionText: '',
      participantIds,
      submissions,
    };
    room.phase = this.getInitialPhaseForSettings(room.settings);
  }

  startGame(code: string, hostId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung kann das Spiel starten.' };
    }

    const activePlayers = room.players.filter((p) => p.isPlaying);
    if (activePlayers.length < 2) {
      return { ok: false, error: 'Es werden mindestens 2 mitspielende Personen benötigt.' };
    }

    const now = this.nowFn();
    room.history = [];
    room.gameStartedAt = now;
    room.endReason = null;
    if (room.settings.endCondition.type === 'duration') {
      room.endsAtTimestamp = now + room.settings.endCondition.minutes * 60 * 1000;
    } else {
      room.endsAtTimestamp = null;
    }

    this.initNewRound(room, 1);
    this.touch(room);
    return { ok: true };
  }

  setQuestionText(code: string, hostId: string, text: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf die Frage eintragen.' };
    }
    if (!room.currentRound) {
      return { ok: false, error: 'Keine aktive Runde.' };
    }
    room.currentRound.questionText = text.trim().slice(0, 220);
    this.touch(room);
    return { ok: true };
  }

  private getSubmission(room: Room, playerId: string): RoundSubmission | null {
    if (!room.currentRound) return null;
    if (!room.currentRound.participantIds.includes(playerId)) return null;
    if (!room.currentRound.submissions[playerId]) {
      room.currentRound.submissions[playerId] = this.createEmptySubmission();
    }
    return room.currentRound.submissions[playerId];
  }

  submitAnswer(code: string, playerId: string, rawAnswer: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (room.phase !== 'collect_v1' && room.phase !== 'collect_answers_v2') {
      return { ok: false, error: 'Antworten können in dieser Phase nicht mehr geändert werden.' };
    }
    if (room.settings.answerMode !== 'digital') {
      return { ok: false, error: 'In diesem Modus werden Antworten nicht digital eingegeben.' };
    }

    const sub = this.getSubmission(room, playerId);
    if (!sub) return { ok: false, error: 'Du nimmst an dieser Runde nicht aktiv teil.' };

    const trimmed = rawAnswer.trim().slice(0, 100);
    sub.rawAnswer = trimmed.length > 0 ? trimmed : null;
    sub.parsedNumeric = sub.rawAnswer ? parseGermanNumber(sub.rawAnswer) : null;
    sub.isReady = false;
    sub.submittedAt = this.nowFn();
    this.touch(room);
    return { ok: true };
  }

  placeCard(code: string, playerId: string, targetPlayerId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (room.phase !== 'collect_v1' && room.phase !== 'place_cards_v2') {
      return { ok: false, error: 'Die Arschkarte kann gerade nicht gesetzt werden.' };
    }
    if (!room.currentRound || !room.currentRound.participantIds.includes(targetPlayerId)) {
      return { ok: false, error: 'Ungültiger Zielspieler.' };
    }
    if (!canPlaceCardOnTarget(room.settings.variant, playerId, targetPlayerId)) {
      return {
        ok: false,
        error: 'In Variante 1 darfst du deine Arschkarte nicht auf dich selbst setzen!',
      };
    }

    const sub = this.getSubmission(room, playerId);
    if (!sub) return { ok: false, error: 'Du nimmst an dieser Runde nicht aktiv teil.' };

    sub.cardTargetPlayerId = targetPlayerId;
    sub.isReady = false;
    sub.submittedAt = this.nowFn();
    this.touch(room);
    return { ok: true };
  }

  private canPlayerLockIn(room: Room, sub: RoundSubmission): RoomResult {
    if (room.phase === 'collect_v1') {
      if (room.settings.answerMode === 'digital' && !sub.rawAnswer) {
        return { ok: false, error: 'Bitte gib zuerst deine Antwort ein.' };
      }
      if (!sub.cardTargetPlayerId) {
        return { ok: false, error: 'Bitte setze zuerst deine Arschkarte auf einen Spieler.' };
      }
      return { ok: true };
    }

    if (room.phase === 'collect_answers_v2') {
      if (!sub.rawAnswer) {
        return { ok: false, error: 'Bitte gib zuerst deine Antwort ein.' };
      }
      return { ok: true };
    }

    if (room.phase === 'place_cards_v2') {
      if (!sub.cardTargetPlayerId) {
        return { ok: false, error: 'Bitte setze zuerst deine Arschkarte.' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Bestätigung ist in dieser Phase nicht möglich.' };
  }

  setPlayerReady(
    code: string,
    playerId: string,
    ready: boolean,
  ): RoomResult<{ autoAdvanced: boolean }> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    const sub = this.getSubmission(room, playerId);
    if (!sub) return { ok: false, error: 'Du nimmst an dieser Runde nicht aktiv teil.' };

    if (ready) {
      const check = this.canPlayerLockIn(room, sub);
      if (!check.ok) return check;
    }

    sub.isReady = ready;
    sub.submittedAt = this.nowFn();

    let autoAdvanced = false;
    if (ready && room.currentRound) {
      const connectedParticipants = room.currentRound.participantIds.filter((pid) => {
        const p = this.findPlayer(room, pid);
        return p && p.connected;
      });
      const allReady =
        connectedParticipants.length > 0 &&
        connectedParticipants.every((pid) => room.currentRound!.submissions[pid]?.isReady);
      // Only auto-advance if all participants (even disconnected ones) are ready, OR
      // if all connected participants are ready and no disconnected player is missing?
      // Better: auto-advance strictly when ALL participants are ready so a brief iOS lock doesn't skip someone!
      const strictlyAllReady = room.currentRound.participantIds.every(
        (pid) => room.currentRound!.submissions[pid]?.isReady,
      );
      if (strictlyAllReady || (allReady && connectedParticipants.length === room.currentRound.participantIds.length)) {
        this.transitionPhase(room);
        autoAdvanced = true;
      }
    }

    this.touch(room);
    return { ok: true, autoAdvanced };
  }

  private transitionPhase(room: Room): void {
    if (!room.currentRound) return;
    if (room.phase === 'collect_v1') {
      room.phase = 'evaluate';
    } else if (room.phase === 'collect_answers_v2') {
      // Reset ready flags so everyone confirms their card placement in step 2
      for (const pid of room.currentRound.participantIds) {
        const sub = room.currentRound.submissions[pid];
        if (sub) sub.isReady = false;
      }
      room.phase = 'place_cards_v2';
    } else if (room.phase === 'place_cards_v2') {
      room.phase = 'evaluate';
    }
  }

  advancePhase(code: string, hostId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung kann weitergehen.' };
    }
    if (
      room.phase !== 'collect_v1' &&
      room.phase !== 'collect_answers_v2' &&
      room.phase !== 'place_cards_v2'
    ) {
      return { ok: false, error: 'In dieser Phase kann nicht weitergegangen werden.' };
    }

    this.transitionPhase(room);
    this.touch(room);
    return { ok: true };
  }

  commitEvaluation(
    code: string,
    hostId: string,
    payload: { solutionRaw: string; manualOverrides?: ManualOverrides },
  ): RoomResult<{ result: RoundResult }> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf die Runde auswerten.' };
    }
    if (room.phase !== 'evaluate' || !room.currentRound) {
      return { ok: false, error: 'Die Runde ist noch nicht bereit zur Auswertung.' };
    }

    const rawAnswersByPlayerId: Record<string, string | null> = {};
    const cardTargetByPlayerId: Record<string, string | null> = {};
    for (const pid of room.currentRound.participantIds) {
      const sub = room.currentRound.submissions[pid];
      rawAnswersByPlayerId[pid] = sub?.rawAnswer ?? null;
      cardTargetByPlayerId[pid] = sub?.cardTargetPlayerId ?? null;
    }

    const result = evaluateRound({
      roundNumber: room.currentRound.roundNumber,
      variant: room.settings.variant,
      answerMode: room.settings.answerMode,
      questionText: room.currentRound.questionText,
      participantIds: [...room.currentRound.participantIds],
      rawAnswersByPlayerId,
      cardTargetByPlayerId,
      solutionRaw: payload.solutionRaw ?? '',
      manualOverrides: payload.manualOverrides ?? null,
      completedAt: this.nowFn(),
    });

    room.history.push(result);
    room.phase = 'round_result';
    this.touch(room);
    return { ok: true, result };
  }

  reopenEvaluation(code: string, hostId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf die Auswertung korrigieren.' };
    }
    if (room.phase !== 'round_result' || room.history.length === 0) {
      return { ok: false, error: 'Keine abgeschlossene Runde zum Korrigieren vorhanden.' };
    }

    room.history.pop();
    room.phase = 'evaluate';
    this.touch(room);
    return { ok: true };
  }

  nextRound(code: string, hostId: string): RoomResult<{ gameEnded: boolean }> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf die nächste Runde starten.' };
    }
    if (room.phase !== 'round_result') {
      return { ok: false, error: 'Die aktuelle Runde ist noch nicht abgeschlossen.' };
    }

    const leaderboard = computeLeaderboard(room.players, room.history);
    const endCheck = checkGameEnd(
      room.settings.endCondition,
      leaderboard,
      room.history.length,
      room.endsAtTimestamp,
      this.nowFn(),
    );

    if (endCheck.ended) {
      room.phase = 'game_over';
      room.endReason = endCheck.reason;
      this.touch(room);
      return { ok: true, gameEnded: true };
    }

    this.initNewRound(room, room.history.length + 1);
    this.touch(room);
    return { ok: true, gameEnded: false };
  }

  endGame(code: string, hostId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf das Spiel beenden.' };
    }
    if (room.phase === 'lobby') {
      return { ok: false, error: 'Das Spiel hat noch nicht begonnen.' };
    }
    room.phase = 'game_over';
    room.endReason = 'Von der Spielleitung beendet';
    this.touch(room);
    return { ok: true };
  }

  restartGame(code: string, hostId: string): RoomResult {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Raum nicht gefunden.' };
    if (!this.ensureHost(room, hostId)) {
      return { ok: false, error: 'Nur die Spielleitung darf eine neue Partie starten.' };
    }
    room.phase = 'lobby';
    room.currentRound = null;
    room.history = [];
    room.gameStartedAt = null;
    room.endsAtTimestamp = null;
    room.endReason = null;
    for (const p of room.players) {
      p.isPlaying = p.isHost ? room.settings.hostPlays : true;
    }
    this.touch(room);
    return { ok: true };
  }

  getSanitizedStateForPlayer(code: string, viewerPlayerId: string): ClientRoomState | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return null;

    const leaderboard = computeLeaderboard(room.players, room.history);
    const awards = room.phase === 'game_over' ? computeAwards(leaderboard) : [];

    const publicPlayers: Player[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      isHost: p.isHost,
      isPlaying: p.isPlaying,
      connected: p.connected,
      joinedAt: p.joinedAt,
      disconnectedAt: p.disconnectedAt,
    }));

    const answersRevealed =
      room.phase === 'place_cards_v2' ||
      room.phase === 'evaluate' ||
      room.phase === 'round_result' ||
      room.phase === 'game_over';

    const cardsRevealed =
      room.phase === 'evaluate' ||
      room.phase === 'round_result' ||
      room.phase === 'game_over';

    let sanitizedRound: ClientRoomState['currentRound'] = null;
    if (room.currentRound) {
      const submissions: Record<string, SanitizedSubmission> = {};
      for (const pid of room.currentRound.participantIds) {
        const sub = room.currentRound.submissions[pid] ?? this.createEmptySubmission();
        const isSelf = pid === viewerPlayerId;
        const entry: SanitizedSubmission = {
          hasAnswer: Boolean(sub.rawAnswer && sub.rawAnswer.trim().length > 0),
          hasCard: Boolean(sub.cardTargetPlayerId),
          isReady: sub.isReady,
        };
        if (isSelf || answersRevealed) {
          entry.rawAnswer = sub.rawAnswer;
          entry.parsedNumeric = sub.parsedNumeric;
        }
        if (isSelf || cardsRevealed) {
          entry.cardTargetPlayerId = sub.cardTargetPlayerId;
        }
        submissions[pid] = entry;
      }

      sanitizedRound = {
        roundNumber: room.currentRound.roundNumber,
        questionText: room.currentRound.questionText,
        participantIds: [...room.currentRound.participantIds],
        submissions,
      };
    }

    return {
      code: room.code,
      phase: room.phase,
      settings: {
        ...room.settings,
        endCondition: { ...room.settings.endCondition },
      },
      selfPlayerId: viewerPlayerId,
      players: publicPlayers,
      currentRound: sanitizedRound,
      lastRoundResult:
        room.history.length > 0 ? room.history[room.history.length - 1] : null,
      history: room.history,
      leaderboard,
      awards,
      gameStartedAt: room.gameStartedAt,
      endsAtTimestamp: room.endsAtTimestamp,
      endReason: room.endReason,
      serverTime: this.nowFn(),
    };
  }
}

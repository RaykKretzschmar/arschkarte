import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientRoomState,
  ManualOverrides,
  RoomSettings,
  SessionInfo,
} from '../shared/types.ts';
import { normalizeRoomCode } from '../shared/validation.ts';
import { RulesModal } from './components/RulesModal.tsx';
import { getSocket } from './lib/socket.ts';
import { clearSession, loadSession, saveSession } from './lib/storage.ts';
import { HomeView } from './views/HomeView.tsx';
import { LocalGameView } from './views/LocalGameView.tsx';
import { MultiplayerView } from './views/MultiplayerView.tsx';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'multiplayer' | 'local'>('home');
  const [room, setRoom] = useState<ClientRoomState | null>(null);
  const [connected, setConnected] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [savedSession, setSavedSession] = useState<SessionInfo | null>(() => loadSession());
  const [initialJoinCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    return raw ? normalizeRoomCode(raw) : null;
  });

  const screenRef = useRef(screen);
  screenRef.current = screen;
  const savedSessionRef = useRef(savedSession);
  savedSessionRef.current = savedSession;

  const attemptRejoin = useCallback((session: SessionInfo, silent = false) => {
    const socket = getSocket();
    if (!silent) setBusy(true);
    setErrorMessage(null);
    socket.emit(
      'room:rejoin',
      { code: session.code, playerToken: session.playerToken },
      (res) => {
        if (!silent) setBusy(false);
        if (res.ok) {
          setRoom(res.state);
          setScreen('multiplayer');
        } else {
          clearSession();
          setSavedSession(null);
          if (!silent) setErrorMessage(res.error);
          if (screenRef.current === 'multiplayer') {
            setScreen('home');
            setRoom(null);
          }
        }
      },
    );
  }, []);

  useEffect(() => {
    const socket = getSocket();
    setConnected(socket.connected);

    const onConnect = () => {
      setConnected(true);
      const session = savedSessionRef.current;
      if (session && screenRef.current === 'multiplayer') {
        attemptRejoin(session, true);
      }
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onRoomState = (nextState: ClientRoomState) => {
      setRoom(nextState);
    };

    const onKicked = ({ reason }: { reason: string }) => {
      clearSession();
      setSavedSession(null);
      setRoom(null);
      setScreen('home');
      setErrorMessage(reason);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('room:kicked', onKicked);

    // Recover gracefully when iOS/Android wakes up from sleep or background tab
    const onWake = () => {
      if (document.visibilityState === 'hidden') return;
      if (screenRef.current !== 'multiplayer') return;
      if (!socket.connected) {
        socket.connect();
      } else {
        const session = savedSessionRef.current;
        if (session) {
          socket.emit('room:sync', (res) => {
            if (!res?.ok) {
              attemptRejoin(session, true);
            }
          });
        }
      }
    };

    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('pageshow', onWake);
    window.addEventListener('online', onWake);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('room:kicked', onKicked);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('pageshow', onWake);
      window.removeEventListener('online', onWake);
    };
  }, [attemptRejoin]);

  const handleCreateRoom = (name: string, avatar: string) => {
    const socket = getSocket();
    setBusy(true);
    setErrorMessage(null);
    socket.emit('room:create', { name, avatar }, (res) => {
      setBusy(false);
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }
      const session: SessionInfo = {
        code: res.code,
        playerId: res.playerId,
        playerToken: res.playerToken,
        playerName: name,
        avatar,
      };
      saveSession(session);
      setSavedSession(session);
      setRoom(res.state);
      setScreen('multiplayer');
      // Update URL cleanly without reloading
      window.history.replaceState({}, '', `/?room=${encodeURIComponent(res.code)}`);
    });
  };

  const handleJoinRoom = (code: string, name: string, avatar: string) => {
    const socket = getSocket();
    setBusy(true);
    setErrorMessage(null);
    socket.emit('room:join', { code, name, avatar }, (res) => {
      setBusy(false);
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }
      const session: SessionInfo = {
        code: res.code,
        playerId: res.playerId,
        playerToken: res.playerToken,
        playerName: name,
        avatar,
      };
      saveSession(session);
      setSavedSession(session);
      setRoom(res.state);
      setScreen('multiplayer');
      window.history.replaceState({}, '', `/?room=${encodeURIComponent(res.code)}`);
    });
  };

  const handleLeaveRoom = () => {
    const socket = getSocket();
    socket.emit('room:leave');
    clearSession();
    setSavedSession(null);
    setRoom(null);
    setScreen('home');
    setErrorMessage(null);
    window.history.replaceState({}, '', '/');
  };

  const emitWithError = (fn: () => void) => {
    setErrorMessage(null);
    fn();
  };

  const socket = getSocket();

  return (
    <>
      {screen === 'home' && (
        <HomeView
          initialJoinCode={initialJoinCode}
          savedSession={savedSession}
          errorMessage={errorMessage}
          busy={busy}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onRejoinSaved={() => savedSession && attemptRejoin(savedSession, false)}
          onDismissSaved={() => {
            clearSession();
            setSavedSession(null);
          }}
          onStartLocal={() => setScreen('local')}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === 'multiplayer' && room && (
        <MultiplayerView
          room={room}
          connected={connected}
          onUpdateSettings={(partial: Partial<RoomSettings>) =>
            emitWithError(() => socket.emit('room:updateSettings', partial))
          }
          onStartGame={() => emitWithError(() => socket.emit('game:start'))}
          onSetQuestion={(text) => socket.emit('game:setQuestion', { text })}
          onSubmitAnswer={(rawAnswer) => socket.emit('round:submitAnswer', { rawAnswer })}
          onPlaceCard={(targetPlayerId) => socket.emit('round:placeCard', { targetPlayerId })}
          onSetReady={(ready) => socket.emit('round:setReady', { ready })}
          onAdvancePhase={() => socket.emit('round:advance')}
          onCommitEvaluation={(payload: {
            solutionRaw: string;
            manualOverrides?: ManualOverrides;
          }) => socket.emit('round:commitEvaluation', payload)}
          onReopenEvaluation={() => socket.emit('round:reopenEvaluation')}
          onNextRound={() => socket.emit('game:nextRound')}
          onEndGame={() => socket.emit('game:end')}
          onRestartGame={() => socket.emit('game:restart')}
          onRemovePlayer={(targetPlayerId) =>
            socket.emit('room:removePlayer', { targetPlayerId })
          }
          onTransferHost={(targetPlayerId) =>
            socket.emit('room:transferHost', { targetPlayerId })
          }
          onClaimHost={() => socket.emit('room:claimHost')}
          onLeave={handleLeaveRoom}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === 'local' && (
        <LocalGameView
          onExitHome={() => setScreen('home')}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}

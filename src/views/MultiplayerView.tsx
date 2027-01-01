import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Crown,
  Edit3,
  Eye,
  LogOut,
  MoreVertical,
  Play,
  QrCode,
  ShieldAlert,
  Trash2,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { formatGermanNumber, parseGermanNumber } from '../../shared/numberParser.ts';
import type { ClientRoomState, ManualOverrides, RoomSettings } from '../../shared/types.ts';
import { ArschkarteLogo } from '../components/ArschkarteLogo.tsx';
import { CardPickerGrid } from '../components/CardPickerGrid.tsx';
import { EvaluationPanel } from '../components/EvaluationPanel.tsx';
import { GameOverPodium } from '../components/GameOverPodium.tsx';
import { Leaderboard } from '../components/Leaderboard.tsx';
import { PlayerAvatar } from '../components/PlayerAvatar.tsx';
import { QRInviteModal } from '../components/QRInviteModal.tsx';
import { RoundResultView } from '../components/RoundResultView.tsx';
import { SettingsEditor } from '../components/SettingsEditor.tsx';
import { formatRemainingTime, triggerHaptic } from '../lib/haptics.ts';

interface MultiplayerViewProps {
  room: ClientRoomState;
  connected: boolean;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onStartGame: () => void;
  onSetQuestion: (text: string) => void;
  onSubmitAnswer: (rawAnswer: string) => void;
  onPlaceCard: (targetPlayerId: string) => void;
  onSetReady: (ready: boolean) => void;
  onAdvancePhase: () => void;
  onCommitEvaluation: (payload: {
    solutionRaw: string;
    manualOverrides?: ManualOverrides;
  }) => void;
  onReopenEvaluation: () => void;
  onNextRound: () => void;
  onEndGame: () => void;
  onRestartGame: () => void;
  onRemovePlayer: (targetPlayerId: string) => void;
  onTransferHost: (targetPlayerId: string) => void;
  onClaimHost: () => void;
  onLeave: () => void;
  onOpenRules: () => void;
}

export function MultiplayerView({
  room,
  connected,
  onUpdateSettings,
  onStartGame,
  onSetQuestion,
  onSubmitAnswer,
  onPlaceCard,
  onSetReady,
  onAdvancePhase,
  onCommitEvaluation,
  onReopenEvaluation,
  onNextRound,
  onEndGame,
  onRestartGame,
  onRemovePlayer,
  onTransferHost,
  onClaimHost,
  onLeave,
  onOpenRules,
}: MultiplayerViewProps) {
  const [qrOpen, setQrOpen] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showHostMenu, setShowHostMenu] = useState(false);
  const [answerDraft, setAnswerDraft] = useState('');
  const [questionDraft, setQuestionDraft] = useState('');
  const [nowTick, setNowTick] = useState(Date.now());

  const selfPlayer = useMemo(
    () => room.players.find((p) => p.id === room.selfPlayerId) ?? null,
    [room.players, room.selfPlayerId],
  );
  const isHost = Boolean(selfPlayer?.isHost);
  const isPlaying = Boolean(selfPlayer?.isPlaying);
  const activeHost = useMemo(() => room.players.find((p) => p.isHost) ?? null, [room.players]);

  const canClaimHost =
    !isHost &&
    activeHost !== null &&
    !activeHost.connected &&
    activeHost.disconnectedAt !== null &&
    nowTick - activeHost.disconnectedAt >= 60_000;

  const activePlayers = useMemo(() => {
    if (room.currentRound) {
      const set = new Set(room.currentRound.participantIds);
      return room.players.filter((p) => set.has(p.id));
    }
    return room.players.filter((p) => p.isPlaying);
  }, [room.players, room.currentRound]);

  const selfSub = room.currentRound?.submissions[room.selfPlayerId] ?? null;

  // Keep local answer draft synced when a new round starts
  useEffect(() => {
    setAnswerDraft(selfSub?.rawAnswer ?? '');
  }, [room.currentRound?.roundNumber, room.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setQuestionDraft(room.currentRound?.questionText ?? '');
  }, [room.currentRound?.roundNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tick every second when timer or offline host claim is relevant
  useEffect(() => {
    if (!room.endsAtTimestamp && (!activeHost || activeHost.connected)) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [room.endsAtTimestamp, activeHost]);

  const remainingMs = room.endsAtTimestamp ? room.endsAtTimestamp - nowTick : null;
  const parsedDraft = parseGermanNumber(answerDraft);

  const readyCount = room.currentRound
    ? room.currentRound.participantIds.filter(
        (pid) => room.currentRound!.submissions[pid]?.isReady,
      ).length
    : 0;
  const totalParticipants = room.currentRound?.participantIds.length ?? 0;

  const handleAnswerChange = (val: string) => {
    setAnswerDraft(val);
    onSubmitAnswer(val);
  };

  const canLockReady = (() => {
    if (!selfSub || !isPlaying) return false;
    if (room.phase === 'collect_v1') {
      const needAnswer = room.settings.answerMode === 'digital';
      return (!needAnswer || answerDraft.trim().length > 0) && Boolean(selfSub.cardTargetPlayerId);
    }
    if (room.phase === 'collect_answers_v2') {
      return answerDraft.trim().length > 0;
    }
    if (room.phase === 'place_cards_v2') {
      return Boolean(selfSub.cardTargetPlayerId);
    }
    return false;
  })();

  const handleToggleReady = () => {
    if (!selfSub) return;
    if (!selfSub.isReady) {
      if (room.settings.answerMode === 'digital' && (room.phase === 'collect_v1' || room.phase === 'collect_answers_v2')) {
        onSubmitAnswer(answerDraft);
      }
      triggerHaptic([15, 30, 15]);
      onSetReady(true);
    } else {
      onSetReady(false);
    }
  };

  return (
    <div className="ak-tabletop flex flex-col">
      {/* Top sticky header */}
      <header className="ak-safe-top sticky top-0 z-30 border-b border-[#f7f0e1]/15 bg-[#2c4c52]/92 px-3 pb-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <ArschkarteLogo compact />
            <span className="rounded-md border border-[#f7f0e1]/25 bg-[#1f393e] px-2 py-0.5 text-xs font-black tracking-[0.16em] text-[#f0d07b]">
              {room.code}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {remainingMs !== null && room.phase !== 'lobby' && room.phase !== 'game_over' && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-black ${
                  remainingMs <= 0
                    ? 'bg-[#dc382a] text-white'
                    : 'bg-[#f0d07b] text-[#261b08]'
                }`}
              >
                <Clock className="h-3 w-3" />
                {remainingMs <= 0 ? 'Zeit um' : formatRemainingTime(remainingMs)}
              </span>
            )}

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#f7f0e1]/25 bg-white/10 text-[#f7f0e1]"
              aria-label="QR-Code öffnen"
            >
              <QrCode className="h-4 w-4" />
            </button>

            {room.history.length > 0 && room.phase !== 'round_result' && room.phase !== 'game_over' && (
              <button
                type="button"
                onClick={() => setShowLeaderboardModal(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#f0d07b]/40 bg-[#dca032]/20 text-[#f0d07b]"
                aria-label="Rangliste öffnen"
              >
                <Trophy className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowHostMenu((s) => !s)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#f7f0e1]/25 bg-white/10 text-[#f7f0e1]"
              aria-label="Menü"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Reconnecting banner */}
        {!connected && (
          <div className="mx-auto mt-2 flex max-w-lg items-center justify-center gap-2 rounded-lg bg-[#d97706] px-3 py-1.5 text-xs font-bold text-white">
            <WifiOff className="h-3.5 w-3.5" />
            Verbindung wird wiederhergestellt…
          </div>
        )}
      </header>

      {/* Dropdown Menu */}
      {showHostMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowHostMenu(false)}
        >
          <div
            className="ak-paper absolute right-3 top-16 w-56 space-y-1 rounded-2xl p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setShowHostMenu(false);
                onOpenRules();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold text-[#22252a] hover:bg-[#ede1c7]"
            >
              <BookOpen className="h-4 w-4" /> Spielregeln
            </button>
            <button
              type="button"
              onClick={() => {
                setShowHostMenu(false);
                setQrOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold text-[#22252a] hover:bg-[#ede1c7]"
            >
              <QrCode className="h-4 w-4" /> Mitspieler einladen
            </button>
            {isHost && room.phase !== 'lobby' && room.phase !== 'game_over' && (
              <button
                type="button"
                onClick={() => {
                  setShowHostMenu(false);
                  onEndGame();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold text-[#b7281c] hover:bg-[#fdebe9]"
              >
                <Trophy className="h-4 w-4" /> Spiel beenden
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowHostMenu(false);
                onLeave();
              }}
              className="flex w-full items-center gap-2 rounded-xl border-t border-[#d7c6a3] px-3 py-2 text-left text-sm font-bold text-[#6d675b] hover:bg-[#ede1c7]"
            >
              <LogOut className="h-4 w-4" /> Raum verlassen
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="ak-safe-bottom mx-auto w-full max-w-lg flex-1 space-y-4 px-3 py-4">
        {canClaimHost && (
          <div className="ak-paper-soft flex items-center justify-between gap-2 rounded-xl border-[#d97706] bg-[#fef3c7] p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#78350f]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Spielleitung ist offline. Du kannst übernehmen.
            </div>
            <button
              type="button"
              onClick={onClaimHost}
              className="ak-btn-gold shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-black"
            >
              Übernehmen
            </button>
          </div>
        )}

        {/* ==================== LOBBY ==================== */}
        {room.phase === 'lobby' && (
          <div className="space-y-4">
            <div className="ak-paper rounded-2xl p-4 text-center">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                Raumcode zum Beitreten
              </div>
              <div className="ak-display-font mt-1 text-4xl font-black tracking-[0.26em] text-[#2c4c52]">
                {room.code}
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="ak-btn-green mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-extrabold"
              >
                <QrCode className="h-4 w-4" />
                QR-Code &amp; Link teilen
              </button>
            </div>

            {/* Players list */}
            <div className="ak-paper rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-black text-[#22252a]">
                  Spieler ({room.players.length})
                </h2>
                <span className="text-xs font-semibold text-[#6d675b]">
                  Mind. 2 zum Starten
                </span>
              </div>

              <div className="space-y-2">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-xl border border-[#d7c6a3] bg-white px-3 py-2"
                  >
                    <PlayerAvatar
                      avatar={p.avatar}
                      color={p.color}
                      name={p.name}
                      size="sm"
                      disconnected={!p.connected}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-[#22252a]">
                          {p.name}
                        </span>
                        {p.id === room.selfPlayerId && (
                          <span className="rounded bg-[#ede1c7] px-1.5 py-0.5 text-[10px] font-bold text-[#5f5b52]">
                            Du
                          </span>
                        )}
                        {p.isHost && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#f4d892] px-1.5 py-0.5 text-[10px] font-bold text-[#261b08]">
                            <Crown className="h-2.5 w-2.5" /> Host
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#6d675b]">
                        {!p.connected
                          ? 'Offline…'
                          : !p.isPlaying
                            ? 'Nur Spielleitung'
                            : 'Bereit'}
                      </div>
                    </div>

                    {isHost && p.id !== room.selfPlayerId && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onTransferHost(p.id)}
                          title="Spielleitung übergeben"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#d7c6a3] bg-[#f7f0e1] text-[#8a6116]"
                        >
                          <Crown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemovePlayer(p.id)}
                          title="Entfernen"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#d7c6a3] bg-[#fdebe9] text-[#b7281c]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Settings */}
            <div className="ak-paper rounded-2xl p-4">
              <h2 className="mb-3 text-base font-black text-[#22252a]">Einstellungen</h2>
              <SettingsEditor
                settings={room.settings}
                onChange={onUpdateSettings}
                disabled={!isHost}
              />
              {!isHost && (
                <p className="mt-3 text-center text-xs font-semibold text-[#5f5b52]">
                  Warte, bis die Spielleitung die Runde startet…
                </p>
              )}
            </div>

            {isHost && (
              <button
                type="button"
                disabled={room.players.filter((p) => p.isPlaying).length < 2}
                onClick={onStartGame}
                className="ak-btn-primary flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-4 text-lg font-extrabold disabled:opacity-50"
              >
                <Play className="h-5 w-5 fill-current" />
                Spiel starten
              </button>
            )}
          </div>
        )}

        {/* ==================== COLLECT PHASES ==================== */}
        {(room.phase === 'collect_v1' ||
          room.phase === 'collect_answers_v2' ||
          room.phase === 'place_cards_v2') &&
          room.currentRound && (
            <div className="space-y-4">
              {/* Round header + progress pills */}
              <div className="ak-paper rounded-2xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-[#2c4c52] px-2.5 py-0.5 text-xs font-bold text-[#f7f0e1]">
                        Runde {room.currentRound.roundNumber}
                      </span>
                      <span className="rounded-full bg-[#ede1c7] px-2 py-0.5 text-[11px] font-bold text-[#3f3b34]">
                        {room.phase === 'collect_v1'
                          ? 'Variante 1 · Blind'
                          : room.phase === 'collect_answers_v2'
                            ? 'Variante 2 · Schritt 1/2'
                            : 'Variante 2 · Schritt 2/2'}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-[#2b4f36]">
                    {readyCount}/{totalParticipants} fertig
                  </span>
                </div>

                {/* Optional question caption */}
                {isHost ? (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={180}
                      value={questionDraft}
                      onChange={(e) => {
                        setQuestionDraft(e.target.value);
                        onSetQuestion(e.target.value);
                      }}
                      placeholder="Optional: Stichwort zur Frage notieren…"
                      className="w-full rounded-xl border border-[#d7c6a3] bg-white px-3 py-2 text-sm text-[#22252a] outline-none focus:border-[#467855]"
                    />
                  </div>
                ) : room.currentRound.questionText ? (
                  <div className="mt-2.5 rounded-xl border border-[#d7c6a3] bg-white/80 px-3 py-2 text-sm font-bold text-[#22252a]">
                    „{room.currentRound.questionText}“
                  </div>
                ) : null}

                {/* Compact readiness dots */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {activePlayers.map((p) => {
                    const sub = room.currentRound!.submissions[p.id];
                    const ready = Boolean(sub?.isReady);
                    return (
                      <div
                        key={p.id}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
                          ready
                            ? 'border-[#467855] bg-[#e6f2ea] text-[#1e3826]'
                            : 'border-[#d7c6a3] bg-white text-[#6d675b]'
                        }`}
                      >
                        <span>{p.avatar}</span>
                        <span className="max-w-[70px] truncate">{p.name}</span>
                        {ready && <Check className="h-3 w-3 text-[#467855]" />}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Player input area */}
              {!isPlaying ? (
                <div className="ak-paper rounded-2xl p-5 text-center">
                  <p className="text-sm font-bold text-[#2c4c52]">
                    Du moderierst diese Runde als Spielleitung.
                  </p>
                  <p className="mt-1 text-xs text-[#5f5b52]">
                    Sobald alle fertig sind, geht es automatisch weiter — oder du klickst unten.
                  </p>
                </div>
              ) : (
                <>
                  {/* Digital answer input */}
                  {room.settings.answerMode === 'digital' &&
                    (room.phase === 'collect_v1' || room.phase === 'collect_answers_v2') && (
                      <div className="ak-paper rounded-2xl p-4">
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                            Deine Schätzung / Antwort
                          </label>
                          {answerDraft.trim().length > 0 && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                parsedDraft !== null
                                  ? 'bg-[#e6f2ea] text-[#2b4f36]'
                                  : 'bg-[#fef3c7] text-[#854d0e]'
                              }`}
                            >
                              {parsedDraft !== null
                                ? `Erkannt: ${formatGermanNumber(parsedDraft)}`
                                : 'Text-Antwort'}
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          disabled={Boolean(selfSub?.isReady)}
                          value={answerDraft}
                          onChange={(e) => handleAnswerChange(e.target.value)}
                          placeholder="Deine Antwort eingeben…"
                          className="w-full rounded-xl border-2 border-[#d7c6a3] bg-white px-4 py-3 text-lg font-extrabold text-[#22252a] outline-none focus:border-[#467855] disabled:opacity-70"
                        />
                        <p className="mt-1.5 text-[11px] text-[#6d675b]">
                          Bleibt geheim, bis alle aufdecken.
                        </p>
                      </div>
                    )}

                  {/* Card picker */}
                  {(room.phase === 'collect_v1' || room.phase === 'place_cards_v2') && (
                    <div className="ak-paper rounded-2xl p-4">
                      <CardPickerGrid
                        variant={room.settings.variant}
                        players={activePlayers}
                        selfPlayerId={room.selfPlayerId}
                        selectedTargetId={selfSub?.cardTargetPlayerId ?? null}
                        onSelect={(targetId) => onPlaceCard(targetId)}
                        disabled={Boolean(selfSub?.isReady)}
                        revealedAnswers={
                          room.phase === 'place_cards_v2' && room.settings.answerMode === 'digital'
                            ? room.currentRound.submissions
                            : undefined
                        }
                      />
                    </div>
                  )}

                  {/* Ready / Lock-in button */}
                  <button
                    type="button"
                    disabled={!selfSub?.isReady && !canLockReady}
                    onClick={handleToggleReady}
                    className={`flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold disabled:opacity-50 ${
                      selfSub?.isReady
                        ? 'border-2 border-[#d7c6a3] bg-[#ede1c7] text-[#22252a]'
                        : 'ak-btn-green'
                    }`}
                  >
                    {selfSub?.isReady ? (
                      <>
                        <Edit3 className="h-4 w-4" />
                        Eingabe ändern (Warte auf andere…)
                      </>
                    ) : (
                      <>
                        <Check className="h-5 w-5" />
                        {room.phase === 'collect_answers_v2'
                          ? 'Antwort abgeben'
                          : 'Arschkarte einloggen'}
                      </>
                    )}
                  </button>
                </>
              )}

              {/* Host manual advance button */}
              {isHost && (
                <button
                  type="button"
                  onClick={onAdvancePhase}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#f7f0e1]/40 bg-[#2c4c52]/80 px-4 text-sm font-bold text-[#f7f0e1]"
                >
                  <Eye className="h-4 w-4" />
                  {room.phase === 'collect_answers_v2'
                    ? 'Alle Antworten jetzt aufdecken'
                    : 'Jetzt aufdecken & auswerten'}
                </button>
              )}
            </div>
          )}

        {/* ==================== EVALUATE ==================== */}
        {room.phase === 'evaluate' && room.currentRound && (
          <EvaluationPanel
            roundNumber={room.currentRound.roundNumber}
            variant={room.settings.variant}
            answerMode={room.settings.answerMode}
            questionText={room.currentRound.questionText}
            players={room.players}
            entries={room.currentRound.participantIds.map((pid) => {
              const sub = room.currentRound!.submissions[pid];
              return {
                playerId: pid,
                rawAnswer: sub?.rawAnswer ?? null,
                cardTargetPlayerId: sub?.cardTargetPlayerId ?? null,
              };
            })}
            isHost={isHost}
            onCommit={onCommitEvaluation}
          />
        )}

        {/* ==================== ROUND RESULT ==================== */}
        {room.phase === 'round_result' && room.lastRoundResult && (
          <RoundResultView
            result={room.lastRoundResult}
            players={room.players}
            leaderboard={room.leaderboard}
            selfPlayerId={room.selfPlayerId}
            isHost={isHost}
            onNextRound={onNextRound}
            onReopenEvaluation={onReopenEvaluation}
            onEndGame={onEndGame}
          />
        )}

        {/* ==================== GAME OVER ==================== */}
        {room.phase === 'game_over' && (
          <GameOverPodium
            leaderboard={room.leaderboard}
            awards={room.awards}
            history={room.history}
            players={room.players}
            endReason={room.endReason}
            selfPlayerId={room.selfPlayerId}
            isHost={isHost}
            onRestart={onRestartGame}
            onExitHome={onLeave}
          />
        )}
      </main>

      <QRInviteModal code={room.code} open={qrOpen} onClose={() => setQrOpen(false)} />

      {showLeaderboardModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowLeaderboardModal(false)}
        >
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <Leaderboard
              entries={room.leaderboard}
              highlightPlayerId={room.selfPlayerId}
              showDeltas
            />
            <button
              type="button"
              onClick={() => setShowLeaderboardModal(false)}
              className="ak-btn-green mt-3 min-h-11 w-full rounded-xl text-sm font-extrabold"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

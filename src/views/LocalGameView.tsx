import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Eye,
  Play,
  Plus,
  Smartphone,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { formatGermanNumber, parseGermanNumber } from '../../shared/numberParser.ts';
import { PLAYER_AVATARS } from '../../shared/validation.ts';
import { ArschkarteLogo } from '../components/ArschkarteLogo.tsx';
import { CardPickerGrid } from '../components/CardPickerGrid.tsx';
import { EvaluationPanel } from '../components/EvaluationPanel.tsx';
import { GameOverPodium } from '../components/GameOverPodium.tsx';
import { Leaderboard } from '../components/Leaderboard.tsx';
import { PlayerAvatar } from '../components/PlayerAvatar.tsx';
import { RoundResultView } from '../components/RoundResultView.tsx';
import { SettingsEditor } from '../components/SettingsEditor.tsx';
import { formatRemainingTime, triggerHaptic } from '../lib/haptics.ts';
import {
  createInitialLocalGameState,
  localAddPlayer,
  localAdvancePhase,
  localCommitEvaluation,
  localConfirmActivePlayer,
  localDerivedStats,
  localEndGame,
  localNextRound,
  localOpenCurtain,
  localPlaceCard,
  localRemovePlayer,
  localRenamePlayer,
  localReopenEvaluation,
  localRestartGame,
  localSetAnswer,
  localSetPlayerAvatar,
  localSetQuestion,
  localStartGame,
  type LocalGameState,
} from '../lib/localStore.ts';
import { loadLocalGameRaw, saveLocalGameRaw } from '../lib/storage.ts';

interface LocalGameViewProps {
  onExitHome: () => void;
  onOpenRules: () => void;
}

export function LocalGameView({ onExitHome, onOpenRules }: LocalGameViewProps) {
  const [state, setState] = useState<LocalGameState>(() => {
    const saved = loadLocalGameRaw<LocalGameState>();
    return saved && Array.isArray(saved.players) ? saved : createInitialLocalGameState();
  });
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    saveLocalGameRaw(state);
  }, [state]);

  useEffect(() => {
    if (!state.endsAtTimestamp) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.endsAtTimestamp]);

  const { leaderboard, awards } = localDerivedStats(state);
  const lastResult =
    state.history.length > 0 ? state.history[state.history.length - 1] : null;
  const remainingMs = state.endsAtTimestamp ? state.endsAtTimestamp - nowTick : null;

  const activePlayer =
    state.currentRound ? state.players[state.currentRound.activePlayerIndex] ?? null : null;
  const activeSub =
    activePlayer && state.currentRound
      ? state.currentRound.submissions[activePlayer.id]
      : null;

  const canConfirmActive = (() => {
    if (!activeSub) return false;
    if (state.phase === 'collect_v1') {
      const needAnswer = state.settings.answerMode === 'digital';
      return (
        (!needAnswer || Boolean(activeSub.rawAnswer?.trim())) &&
        Boolean(activeSub.cardTargetPlayerId)
      );
    }
    if (state.phase === 'collect_answers_v2') {
      return Boolean(activeSub.rawAnswer?.trim());
    }
    if (state.phase === 'place_cards_v2') {
      return Boolean(activeSub.cardTargetPlayerId);
    }
    return false;
  })();

  const handleAddPlayer = () => {
    setState((s) => localAddPlayer(s, newPlayerName));
    setNewPlayerName('');
  };

  return (
    <div className="ak-tabletop flex flex-col">
      <header className="ak-safe-top sticky top-0 z-30 border-b border-[#f7f0e1]/15 bg-[#2c4c52]/92 px-3 pb-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExitHome}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#f7f0e1]/25 bg-white/10 text-[#f7f0e1]"
              aria-label="Zur Startseite"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <ArschkarteLogo compact />
          </div>

          <div className="flex items-center gap-1.5">
            {remainingMs !== null && state.phase !== 'lobby' && state.phase !== 'game_over' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f0d07b] px-2 py-1 text-xs font-black text-[#261b08]">
                <Clock className="h-3 w-3" />
                {remainingMs <= 0 ? 'Zeit um' : formatRemainingTime(remainingMs)}
              </span>
            )}
            {state.history.length > 0 && state.phase !== 'round_result' && state.phase !== 'game_over' && (
              <button
                type="button"
                onClick={() => setShowLeaderboard(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#f0d07b]/40 bg-[#dca032]/20 text-[#f0d07b]"
                aria-label="Rangliste"
              >
                <Trophy className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenRules}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#f7f0e1]/25 bg-white/10 text-[#f7f0e1]"
              aria-label="Regeln"
            >
              <BookOpen className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="ak-safe-bottom mx-auto w-full max-w-lg flex-1 space-y-4 px-3 py-4">
        {/* ==================== SETUP LOBBY ==================== */}
        {state.phase === 'lobby' && (
          <div className="space-y-4">
            <div className="ak-paper rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-black text-[#22252a]">
                  Einzelgerät-Modus
                </h2>
                <span className="rounded-full bg-[#ede1c7] px-2 py-0.5 text-[11px] font-bold text-[#5f5b52]">
                  Offline spielbar
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setState((s) => ({ ...s, inputMode: 'pass_and_play' }))}
                  className={`rounded-xl border-2 p-2.5 text-left transition ${
                    state.inputMode === 'pass_and_play'
                      ? 'border-[#467855] bg-[#e6f2ea] text-[#1e3826]'
                      : 'border-[#d7c6a3] bg-white/80 text-[#3f3b34]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-extrabold">
                    <Smartphone className="h-4 w-4" /> Herumreichen
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    Verdeckte Eingabe nacheinander
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setState((s) => ({ ...s, inputMode: 'moderator' }))}
                  className={`rounded-xl border-2 p-2.5 text-left transition ${
                    state.inputMode === 'moderator'
                      ? 'border-[#467855] bg-[#e6f2ea] text-[#1e3826]'
                      : 'border-[#d7c6a3] bg-white/80 text-[#3f3b34]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-extrabold">
                    <Users className="h-4 w-4" /> Spielleiter
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    Alles schnell auf einem Screen
                  </div>
                </button>
              </div>
            </div>

            {/* Players */}
            <div className="ak-paper rounded-2xl p-4">
              <h2 className="mb-3 text-base font-black text-[#22252a]">
                Spieler ({state.players.length}/12)
              </h2>

              <div className="space-y-2">
                {state.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 rounded-xl border border-[#d7c6a3] bg-white px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const idx = PLAYER_AVATARS.indexOf(
                          p.avatar as (typeof PLAYER_AVATARS)[number],
                        );
                        const next = PLAYER_AVATARS[(idx + 1) % PLAYER_AVATARS.length];
                        setState((s) => localSetPlayerAvatar(s, p.id, next));
                      }}
                      title="Avatar wechseln"
                    >
                      <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" />
                    </button>
                    <input
                      type="text"
                      maxLength={20}
                      value={p.name}
                      onChange={(e) =>
                        setState((s) => localRenamePlayer(s, p.id, e.target.value))
                      }
                      className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-extrabold text-[#22252a] outline-none focus:border-[#d7c6a3] focus:bg-[#f7f0e1]"
                    />
                    <button
                      type="button"
                      disabled={state.players.length <= 2}
                      onClick={() => setState((s) => localRemovePlayer(s, p.id))}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d7c6a3] bg-[#fdebe9] text-[#b7281c] disabled:opacity-35"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {state.players.length < 12 && (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={20}
                    value={newPlayerName}
                    onChange={(e) => setNewPlayerName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPlayer();
                      }
                    }}
                    placeholder="Neuer Spieler…"
                    className="min-w-0 flex-1 rounded-xl border-2 border-[#d7c6a3] bg-white px-3 py-2 text-sm font-bold text-[#22252a] outline-none focus:border-[#467855]"
                  />
                  <button
                    type="button"
                    onClick={handleAddPlayer}
                    className="ak-btn-green flex min-h-10 shrink-0 items-center gap-1 rounded-xl px-3.5 text-sm font-extrabold"
                  >
                    <Plus className="h-4 w-4" />
                    Hinzufügen
                  </button>
                </div>
              )}
            </div>

            <div className="ak-paper rounded-2xl p-4">
              <h2 className="mb-3 text-base font-black text-[#22252a]">Einstellungen</h2>
              <SettingsEditor
                settings={state.settings}
                showHostPlaysToggle={false}
                onChange={(partial) =>
                  setState((s) => ({
                    ...s,
                    settings: { ...s.settings, ...partial },
                  }))
                }
              />
            </div>

            <button
              type="button"
              onClick={() => setState((s) => localStartGame(s))}
              className="ak-btn-primary flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-4 text-lg font-extrabold"
            >
              <Play className="h-5 w-5 fill-current" />
              Spiel starten
            </button>
          </div>
        )}

        {/* ==================== PASS & PLAY ==================== */}
        {state.inputMode === 'pass_and_play' &&
          (state.phase === 'collect_v1' ||
            state.phase === 'collect_answers_v2' ||
            state.phase === 'place_cards_v2') &&
          state.currentRound &&
          activePlayer &&
          activeSub && (
            <div className="space-y-4">
              {!state.currentRound.curtainOpen ? (
                <div className="ak-paper animate-fade-up rounded-3xl p-6 text-center">
                  <div className="mb-3 text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                    Runde {state.currentRound.roundNumber} ·{' '}
                    {state.currentRound.activePlayerIndex + 1} von {state.players.length}
                  </div>
                  <div className="mx-auto mb-3 flex justify-center">
                    <PlayerAvatar
                      avatar={activePlayer.avatar}
                      color={activePlayer.color}
                      size="lg"
                      ring
                    />
                  </div>
                  <h2 className="ak-display-font text-2xl font-black text-[#22252a]">
                    Gib das Gerät an {activePlayer.name}
                  </h2>
                  <p className="mt-1.5 text-sm text-[#5f5b52]">
                    {state.phase === 'collect_answers_v2'
                      ? 'Nur du darfst deine Schätzung sehen.'
                      : 'Nur du darfst deine Eingabe & Arschkarte sehen.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setState((s) => localOpenCurtain(s))}
                    className="ak-btn-primary mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold"
                  >
                    Ich bin {activePlayer.name}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="ak-paper flex items-center gap-3 rounded-2xl p-3.5">
                    <PlayerAvatar
                      avatar={activePlayer.avatar}
                      color={activePlayer.color}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                        Runde {state.currentRound.roundNumber} · Dran ist
                      </div>
                      <div className="truncate text-lg font-black text-[#22252a]">
                        {activePlayer.name}
                      </div>
                    </div>
                  </div>

                  {state.settings.answerMode === 'digital' &&
                    (state.phase === 'collect_v1' || state.phase === 'collect_answers_v2') && (
                      <div className="ak-paper rounded-2xl p-4">
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                            Deine Schätzung
                          </label>
                          {activeSub.rawAnswer && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                parseGermanNumber(activeSub.rawAnswer) !== null
                                  ? 'bg-[#e6f2ea] text-[#2b4f36]'
                                  : 'bg-[#fef3c7] text-[#854d0e]'
                              }`}
                            >
                              {parseGermanNumber(activeSub.rawAnswer) !== null
                                ? `Zahl: ${formatGermanNumber(parseGermanNumber(activeSub.rawAnswer)!)}`
                                : 'Text-Antwort'}
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          autoFocus
                          value={activeSub.rawAnswer ?? ''}
                          onChange={(e) =>
                            setState((s) => localSetAnswer(s, activePlayer.id, e.target.value))
                          }
                          placeholder="Deine Antwort…"
                          className="w-full rounded-xl border-2 border-[#d7c6a3] bg-white px-4 py-3 text-lg font-extrabold text-[#22252a] outline-none focus:border-[#467855]"
                        />
                      </div>
                    )}

                  {(state.phase === 'collect_v1' || state.phase === 'place_cards_v2') && (
                    <div className="ak-paper rounded-2xl p-4">
                      <CardPickerGrid
                        variant={state.settings.variant}
                        players={state.players}
                        selfPlayerId={activePlayer.id}
                        selectedTargetId={activeSub.cardTargetPlayerId}
                        onSelect={(targetId) =>
                          setState((s) => localPlaceCard(s, activePlayer.id, targetId))
                        }
                        revealedAnswers={
                          state.phase === 'place_cards_v2' &&
                          state.settings.answerMode === 'digital'
                            ? state.currentRound.submissions
                            : undefined
                        }
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!canConfirmActive}
                    onClick={() => {
                      triggerHaptic([15, 25, 15]);
                      setState((s) => localConfirmActivePlayer(s));
                    }}
                    className="ak-btn-green flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold disabled:opacity-50"
                  >
                    <Check className="h-5 w-5" />
                    Bestätigen &amp; verbergen
                  </button>
                </div>
              )}
            </div>
          )}

        {/* ==================== MODERATOR BOARD ==================== */}
        {state.inputMode === 'moderator' &&
          (state.phase === 'collect_v1' ||
            state.phase === 'collect_answers_v2' ||
            state.phase === 'place_cards_v2') &&
          state.currentRound && (
            <div className="space-y-4">
              <div className="ak-paper rounded-2xl p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="rounded-full bg-[#2c4c52] px-2.5 py-0.5 text-xs font-bold text-[#f7f0e1]">
                    Runde {state.currentRound.roundNumber}
                  </span>
                  <span className="text-xs font-bold text-[#5f5b52]">
                    Spielleiter-Übersicht
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={180}
                  value={state.currentRound.questionText}
                  onChange={(e) => setState((s) => localSetQuestion(s, e.target.value))}
                  placeholder="Optional: Stichwort zur Frage…"
                  className="mb-3 w-full rounded-xl border border-[#d7c6a3] bg-white px-3 py-2 text-sm outline-none focus:border-[#467855]"
                />

                <div className="space-y-2.5">
                  {state.players.map((p) => {
                    const sub = state.currentRound!.submissions[p.id];
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[#d7c6a3] bg-white p-3"
                      >
                        <div className="mb-2 flex items-center gap-2">
                          <PlayerAvatar avatar={p.avatar} color={p.color} size="xs" />
                          <span className="text-sm font-extrabold text-[#22252a]">{p.name}</span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {state.settings.answerMode === 'digital' &&
                            (state.phase === 'collect_v1' ||
                              state.phase === 'collect_answers_v2') && (
                              <input
                                type="text"
                                value={sub?.rawAnswer ?? ''}
                                onChange={(e) =>
                                  setState((s) => localSetAnswer(s, p.id, e.target.value))
                                }
                                placeholder="Antwort…"
                                className="rounded-lg border border-[#d7c6a3] bg-[#f7f0e1]/60 px-3 py-2 text-sm font-bold text-[#22252a] outline-none focus:border-[#467855]"
                              />
                            )}
                          {(state.phase === 'collect_v1' ||
                            state.phase === 'place_cards_v2') && (
                            <select
                              value={sub?.cardTargetPlayerId ?? ''}
                              onChange={(e) =>
                                setState((s) => localPlaceCard(s, p.id, e.target.value))
                              }
                              className="rounded-lg border border-[#d7c6a3] bg-[#f7f0e1]/60 px-3 py-2 text-sm font-bold text-[#22252a] outline-none focus:border-[#dc382a]"
                            >
                              <option value="">Arschkarte an…</option>
                              {state.players
                                .filter(
                                  (target) =>
                                    state.settings.variant === 'open' || target.id !== p.id,
                                )
                                .map((target) => (
                                  <option key={target.id} value={target.id}>
                                    {target.avatar} {target.name}
                                    {target.id === p.id ? ' (selbst)' : ''}
                                  </option>
                                ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setState((s) => localAdvancePhase(s))}
                className="ak-btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold"
              >
                <Eye className="h-5 w-5" />
                {state.phase === 'collect_answers_v2'
                  ? 'Weiter: Arschkarten setzen'
                  : 'Zur Auswertung'}
              </button>
            </div>
          )}

        {/* ==================== EVALUATE ==================== */}
        {state.phase === 'evaluate' && state.currentRound && (
          <EvaluationPanel
            roundNumber={state.currentRound.roundNumber}
            variant={state.settings.variant}
            answerMode={state.settings.answerMode}
            questionText={state.currentRound.questionText}
            players={state.players}
            entries={state.players.map((p) => {
              const sub = state.currentRound!.submissions[p.id];
              return {
                playerId: p.id,
                rawAnswer: sub?.rawAnswer ?? null,
                cardTargetPlayerId: sub?.cardTargetPlayerId ?? null,
              };
            })}
            isHost
            onCommit={({ solutionRaw, manualOverrides }) =>
              setState((s) => localCommitEvaluation(s, solutionRaw, manualOverrides))
            }
          />
        )}

        {/* ==================== ROUND RESULT ==================== */}
        {state.phase === 'round_result' && lastResult && (
          <RoundResultView
            result={lastResult}
            players={state.players}
            leaderboard={leaderboard}
            isHost
            onNextRound={() => setState((s) => localNextRound(s))}
            onReopenEvaluation={() => setState((s) => localReopenEvaluation(s))}
            onEndGame={() => setState((s) => localEndGame(s))}
          />
        )}

        {/* ==================== GAME OVER ==================== */}
        {state.phase === 'game_over' && (
          <GameOverPodium
            leaderboard={leaderboard}
            awards={awards}
            history={state.history}
            players={state.players}
            endReason={state.endReason}
            isHost
            onRestart={() => setState((s) => localRestartGame(s))}
            onExitHome={onExitHome}
          />
        )}
      </main>

      {showLeaderboard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowLeaderboard(false)}
        >
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <Leaderboard entries={leaderboard} showDeltas />
            <button
              type="button"
              onClick={() => setShowLeaderboard(false)}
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

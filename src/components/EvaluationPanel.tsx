import { useEffect, useMemo, useState } from 'react';
import { Calculator, CheckCircle2, SlidersHorizontal, Sparkles } from 'lucide-react';
import { formatGermanNumber, parseGermanNumber } from '../../shared/numberParser.ts';
import { canAutoScoreNumerically, evaluateRound } from '../../shared/scoring.ts';
import type {
  AnswerMode,
  GameVariant,
  ManualOverrides,
  Player,
} from '../../shared/types.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { RedCardBadge } from './RedCardBadge.tsx';

export interface EvaluationEntry {
  playerId: string;
  rawAnswer: string | null;
  cardTargetPlayerId: string | null;
}

interface EvaluationPanelProps {
  roundNumber: number;
  variant: GameVariant;
  answerMode: AnswerMode;
  questionText: string;
  players: Player[];
  entries: EvaluationEntry[];
  isHost: boolean;
  onCommit: (payload: { solutionRaw: string; manualOverrides?: ManualOverrides }) => void;
  initialSolutionRaw?: string;
}

export function EvaluationPanel({
  roundNumber,
  variant,
  answerMode,
  questionText,
  players,
  entries,
  isHost,
  onCommit,
  initialSolutionRaw = '',
}: EvaluationPanelProps) {
  const [solutionRaw, setSolutionRaw] = useState(initialSolutionRaw);
  const [manualOpen, setManualOpen] = useState(answerMode === 'cards_only');
  const [manualExact, setManualExact] = useState<string[]>([]);
  const [manualClosest, setManualClosest] = useState<string[]>([]);
  const [manualFarthest, setManualFarthest] = useState<string[]>([]);

  const participantIds = useMemo(() => entries.map((e) => e.playerId), [entries]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const rawAnswersByPlayerId = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const e of entries) map[e.playerId] = e.rawAnswer;
    return map;
  }, [entries]);

  const cardTargetByPlayerId = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const e of entries) map[e.playerId] = e.cardTargetPlayerId;
    return map;
  }, [entries]);

  const cardsReceivedByPlayer = useMemo(() => {
    const map: Record<string, Player[]> = {};
    for (const pid of participantIds) map[pid] = [];
    for (const e of entries) {
      if (e.cardTargetPlayerId && map[e.cardTargetPlayerId]) {
        const giver = playerMap.get(e.playerId);
        if (giver) map[e.cardTargetPlayerId].push(giver);
      }
    }
    return map;
  }, [entries, participantIds, playerMap]);

  const autoEligible = useMemo(
    () => canAutoScoreNumerically(participantIds, rawAnswersByPlayerId, solutionRaw, answerMode),
    [participantIds, rawAnswersByPlayerId, solutionRaw, answerMode],
  );

  // Auto-open manual panel when cards_only or when solution is non-numeric text
  useEffect(() => {
    if (answerMode === 'cards_only') {
      setManualOpen(true);
    } else if (solutionRaw.trim().length > 0 && !autoEligible) {
      setManualOpen(true);
    }
  }, [answerMode, solutionRaw, autoEligible]);

  const effectiveManual = manualOpen || !autoEligible;

  const previewResult = useMemo(
    () =>
      evaluateRound({
        roundNumber,
        variant,
        answerMode,
        questionText,
        participantIds,
        rawAnswersByPlayerId,
        cardTargetByPlayerId,
        solutionRaw,
        manualOverrides: effectiveManual
          ? {
              enabled: true,
              exactPlayerIds: manualExact,
              closestPlayerIds: manualClosest,
              farthestPlayerIds: manualFarthest,
            }
          : null,
      }),
    [
      roundNumber,
      variant,
      answerMode,
      questionText,
      participantIds,
      rawAnswersByPlayerId,
      cardTargetByPlayerId,
      solutionRaw,
      effectiveManual,
      manualExact,
      manualClosest,
      manualFarthest,
    ],
  );

  const parsedSolution = parseGermanNumber(solutionRaw);

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleToggleExact = (id: string) => {
    const nextExact = manualExact.includes(id)
      ? manualExact.filter((x) => x !== id)
      : [...manualExact, id];
    setManualExact(nextExact);
    if (!manualExact.includes(id)) {
      setManualClosest(manualClosest.filter((x) => x !== id));
    }
  };

  const handleToggleClosest = (id: string) => {
    const nextClosest = manualClosest.includes(id)
      ? manualClosest.filter((x) => x !== id)
      : [...manualClosest, id];
    setManualClosest(nextClosest);
    if (!manualClosest.includes(id)) {
      setManualExact(manualExact.filter((x) => x !== id));
    }
  };

  const copyAutoIntoManual = () => {
    if (autoEligible && !manualOpen) {
      const auto = evaluateRound({
        roundNumber,
        variant,
        answerMode,
        questionText,
        participantIds,
        rawAnswersByPlayerId,
        cardTargetByPlayerId,
        solutionRaw,
        manualOverrides: null,
      });
      setManualExact(auto.exactPlayerIds);
      setManualClosest(auto.closestPlayerIds);
      setManualFarthest(auto.farthestPlayerIds);
      setManualOpen(true);
    } else {
      setManualOpen((open) => !open);
    }
  };

  const canCommit =
    answerMode === 'cards_only' ||
    (autoEligible && !manualOpen) ||
    manualExact.length > 0 ||
    manualClosest.length > 0 ||
    manualFarthest.length > 0 ||
    solutionRaw.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Revealed cards overview */}
      <div className="ak-paper rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-[#22252a]">Aufgedeckt!</h2>
            <p className="text-xs text-[#5f5b52]">
              {isHost
                ? 'Gib die korrekte Lösung ein – Punkte werden automatisch berechnet.'
                : 'Die Spielleitung trägt jetzt die korrekte Lösung ein…'}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-[#2c4c52] px-2.5 py-1 text-xs font-bold text-[#f7f0e1]">
            Runde {roundNumber}
          </span>
        </div>

        {questionText && (
          <div className="mb-3 rounded-xl border border-[#d7c6a3] bg-white/80 px-3 py-2 text-sm font-semibold text-[#2c2925]">
            „{questionText}“
          </div>
        )}

        {/* Host solution input */}
        {isHost && (
          <div className="mb-4 rounded-xl border-2 border-[#d7c6a3] bg-[#fffaf0] p-3">
            <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
              <span>Korrekte Lösung {answerMode === 'cards_only' ? '(optional)' : ''}</span>
              {solutionRaw.trim().length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold normal-case ${
                    parsedSolution !== null
                      ? 'bg-[#e6f2ea] text-[#2b4f36]'
                      : 'bg-[#fef3c7] text-[#854d0e]'
                  }`}
                >
                  {parsedSolution !== null
                    ? `Zahl: ${formatGermanNumber(parsedSolution)}`
                    : 'Text → manuell'}
                </span>
              )}
            </label>
            <input
              type="text"
              inputMode={answerMode === 'digital' ? 'decimal' : 'text'}
              value={solutionRaw}
              onChange={(e) => setSolutionRaw(e.target.value)}
              placeholder={answerMode === 'digital' ? 'z. B. 1.500 oder 42,5' : 'Lösung notieren…'}
              className="w-full rounded-xl border-2 border-[#d7c6a3] bg-white px-3.5 py-2.5 text-lg font-extrabold text-[#22252a] outline-none focus:border-[#467855]"
            />

            <div className="mt-2.5 flex items-center justify-between gap-2">
              {autoEligible && !manualOpen ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2b4f36]">
                  <Sparkles className="h-3.5 w-3.5" /> Automatische Auswertung aktiv
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#854d0e]">
                  <Calculator className="h-3.5 w-3.5" /> Manuelle Auswahl aktiv
                </span>
              )}

              {answerMode === 'digital' && (
                <button
                  type="button"
                  onClick={copyAutoIntoManual}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#d7c6a3] bg-[#ede1c7] px-2.5 py-1.5 text-xs font-bold text-[#22252a]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {manualOpen && autoEligible ? 'Auto nutzen' : 'Manuell anpassen'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Per-player revealed card stack + live scoring preview */}
        <div className="space-y-2">
          {entries.map((entry) => {
            const p = playerMap.get(entry.playerId);
            if (!p) return null;
            const score = previewResult.perPlayer[entry.playerId];
            const receivedFrom = cardsReceivedByPlayer[entry.playerId] ?? [];
            const gaveCardTo = entry.cardTargetPlayerId
              ? playerMap.get(entry.cardTargetPlayerId)
              : null;

            return (
              <div
                key={entry.playerId}
                className={`rounded-xl border-2 p-3 transition ${
                  score?.isFarthest
                    ? 'border-[#dc382a] bg-[#fdebe9]/90'
                    : score?.isExact
                      ? 'border-[#467855] bg-[#e6f2ea]/90'
                      : score?.isClosest
                        ? 'border-[#dca032] bg-[#fef6e1]/90'
                        : 'border-[#d7c6a3] bg-white'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <PlayerAvatar avatar={p.avatar} color={p.color} name={p.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="truncate text-sm font-extrabold text-[#22252a]">
                        {p.name}
                      </span>
                      {(solutionRaw.trim().length > 0 || manualOpen) && score && (
                        <span className="rounded-full bg-[#22252a] px-2 py-0.5 text-xs font-black text-[#f7f0e1]">
                          +{score.totalRoundPoints} Pkt
                        </span>
                      )}
                    </div>

                    {answerMode === 'digital' && (
                      <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-black text-[#2c4c52]">
                          {entry.rawAnswer ?? 'Keine Antwort'}
                        </span>
                        {score?.distance !== null && score?.distance !== undefined && (
                          <span className="text-xs font-semibold text-[#5f5b52]">
                            Δ {formatGermanNumber(score.distance)}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {gaveCardTo && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ede1c7] px-2 py-0.5 font-semibold text-[#3f3b34]">
                          Karte an: <strong>{gaveCardTo.name}</strong>
                          {gaveCardTo.id === entry.playerId ? ' (selbst)' : ''}
                        </span>
                      )}
                      {score?.cardPoint === 1 && (
                        <span className="rounded-full bg-[#dc382a] px-2 py-0.5 font-bold text-white">
                          +1 Karte!
                        </span>
                      )}
                      {score?.isExact && (
                        <span className="rounded-full bg-[#467855] px-2 py-0.5 font-bold text-white">
                          +3 Exakt
                        </span>
                      )}
                      {score?.isClosest && (
                        <span className="rounded-full bg-[#dca032] px-2 py-0.5 font-bold text-[#261b08]">
                          +2 Nächster
                        </span>
                      )}
                    </div>

                    {/* Stacked red cards received */}
                    {receivedFrom.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#d7c6a3]/60 pt-1.5">
                        <RedCardBadge size="xs" count={receivedFrom.length} />
                        <span className="text-[11px] font-semibold text-[#7d241b]">
                          {receivedFrom.length}× Arschkarte von{' '}
                          {receivedFrom.map((g) => g.name).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Manual host toggles */}
                {isHost && effectiveManual && (
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-[#d7c6a3]/70 pt-2">
                    <button
                      type="button"
                      onClick={() => handleToggleExact(entry.playerId)}
                      className={`min-h-9 rounded-lg border text-[11px] font-bold transition ${
                        manualExact.includes(entry.playerId)
                          ? 'border-[#2b4f36] bg-[#467855] text-white'
                          : 'border-[#d7c6a3] bg-[#f7f0e1] text-[#3f3b34]'
                      }`}
                    >
                      Exakt (+3)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleClosest(entry.playerId)}
                      className={`min-h-9 rounded-lg border text-[11px] font-bold transition ${
                        manualClosest.includes(entry.playerId)
                          ? 'border-[#a5731a] bg-[#dca032] text-[#261b08]'
                          : 'border-[#d7c6a3] bg-[#f7f0e1] text-[#3f3b34]'
                      }`}
                    >
                      Nächster (+2)
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleId(manualFarthest, entry.playerId, setManualFarthest)}
                      className={`min-h-9 rounded-lg border text-[11px] font-bold transition ${
                        manualFarthest.includes(entry.playerId)
                          ? 'border-[#961e15] bg-[#dc382a] text-white'
                          : 'border-[#d7c6a3] bg-[#f7f0e1] text-[#3f3b34]'
                      }`}
                    >
                      Daneben (🃏)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {isHost && (
        <button
          type="button"
          disabled={!canCommit}
          onClick={() =>
            onCommit({
              solutionRaw,
              manualOverrides: effectiveManual
                ? {
                    enabled: true,
                    exactPlayerIds: manualExact,
                    closestPlayerIds: manualClosest,
                    farthestPlayerIds: manualFarthest,
                  }
                : undefined,
            })
          }
          className="ak-btn-green flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold disabled:opacity-50"
        >
          <CheckCircle2 className="h-5 w-5" />
          Punkte vergeben &amp; Rangliste zeigen
        </button>
      )}
    </div>
  );
}

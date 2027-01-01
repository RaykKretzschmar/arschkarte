import { ArrowRight, Flag, RotateCcw } from 'lucide-react';
import { formatGermanNumber } from '../../shared/numberParser.ts';
import type { LeaderboardEntry, Player, RoundResult } from '../../shared/types.ts';
import { Leaderboard } from './Leaderboard.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { RedCardBadge } from './RedCardBadge.tsx';

interface RoundResultViewProps {
  result: RoundResult;
  players: Player[];
  leaderboard: LeaderboardEntry[];
  selfPlayerId?: string;
  isHost: boolean;
  onNextRound: () => void;
  onReopenEvaluation: () => void;
  onEndGame: () => void;
}

export function RoundResultView({
  result,
  players,
  leaderboard,
  selfPlayerId,
  isHost,
  onNextRound,
  onReopenEvaluation,
  onEndGame,
}: RoundResultViewProps) {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const farthestPlayers = result.farthestPlayerIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));

  const sortedScores = Object.values(result.perPlayer).sort((a, b) => {
    if (b.totalRoundPoints !== a.totalRoundPoints) return b.totalRoundPoints - a.totalRoundPoints;
    if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
    return 0;
  });

  return (
    <div className="space-y-4">
      {/* Round highlight banner */}
      <div className="ak-paper rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#467855] px-2.5 py-0.5 text-xs font-bold text-white">
            Runde {result.roundNumber} ausgewertet
          </span>
          {result.solutionRaw && (
            <span className="rounded-full border border-[#d7c6a3] bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#2c4c52]">
              Lösung:{' '}
              {result.solutionNumeric !== null
                ? formatGermanNumber(result.solutionNumeric)
                : result.solutionRaw}
            </span>
          )}
        </div>

        {result.questionText && (
          <p className="mb-3 text-sm font-semibold text-[#3f3b34]">„{result.questionText}“</p>
        )}

        {farthestPlayers.length > 0 ? (
          <div className="mb-4 flex items-center gap-3 rounded-xl border-2 border-[#dc382a] bg-[#fdebe9] p-3">
            <RedCardBadge size="md" animate />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#b7281c]">
                {farthestPlayers.length > 1
                  ? 'Die Arschkarten gehen an'
                  : 'Die Arschkarte geht an'}
              </div>
              <div className="truncate text-lg font-black text-[#22252a]">
                {farthestPlayers.map((p) => p.name).join(' & ')}
              </div>
              <div className="text-xs text-[#6d322b]">
                {result.cardPointWinnerIds.length > 0
                  ? `${result.cardPointWinnerIds.length} ${
                      result.cardPointWinnerIds.length === 1 ? 'Spieler erhält' : 'Spieler erhalten'
                    } +1 Kartenpunkt!`
                  : 'Niemand hat die Karte richtig gesetzt.'}
              </div>
            </div>
          </div>
        ) : (
          <div className="mb-4 rounded-xl border border-[#467855] bg-[#e6f2ea] p-3 text-center text-sm font-bold text-[#1e3826]">
            Alle lagen gleich nah (oder exakt richtig) — keine Arschkarte diese Runde!
          </div>
        )}

        {/* Per player round breakdown */}
        <div className="space-y-1.5">
          {sortedScores.map((score) => {
            const p = playerMap.get(score.playerId);
            if (!p) return null;
            const target = score.cardTargetPlayerId
              ? playerMap.get(score.cardTargetPlayerId)
              : null;

            return (
              <div
                key={score.playerId}
                className="flex items-center gap-2.5 rounded-xl border border-[#d7c6a3] bg-white/90 px-3 py-2"
              >
                <PlayerAvatar avatar={p.avatar} color={p.color} name={p.name} size="xs" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[#22252a]">{p.name}</span>
                    {score.rawAnswer && (
                      <span className="text-xs font-semibold text-[#2c4c52]">
                        „{score.rawAnswer}“
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                    {score.isExact && (
                      <span className="rounded bg-[#467855] px-1.5 py-0.5 text-white">
                        +3 Exakt
                      </span>
                    )}
                    {score.isClosest && (
                      <span className="rounded bg-[#dca032] px-1.5 py-0.5 text-[#261b08]">
                        +2 Nächster
                      </span>
                    )}
                    {score.cardPoint === 1 && (
                      <span className="rounded bg-[#dc382a] px-1.5 py-0.5 text-white">
                        +1 Karte ({target?.name ?? ''})
                      </span>
                    )}
                    {score.totalRoundPoints === 0 && (
                      <span className="text-[#7a7467]">
                        {target ? `Karte → ${target.name}` : 'Keine Punkte'}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`text-base font-black ${
                    score.totalRoundPoints > 0 ? 'text-[#2b4f36]' : 'text-[#8c8577]'
                  }`}
                >
                  +{score.totalRoundPoints}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Host controls */}
      {isHost && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={onNextRound}
            className="ak-btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold"
          >
            Nächste Runde
            <ArrowRight className="h-5 w-5" />
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onReopenEvaluation}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#f7f0e1]/40 bg-[#2c4c52]/70 px-3 text-xs font-bold text-[#f7f0e1]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Runde korrigieren
            </button>
            <button
              type="button"
              onClick={onEndGame}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#f7f0e1]/40 bg-[#2c4c52]/70 px-3 text-xs font-bold text-[#f7f0e1]"
            >
              <Flag className="h-3.5 w-3.5" />
              Zur Siegerehrung
            </button>
          </div>
        </div>
      )}

      {/* Live Leaderboard */}
      <Leaderboard entries={leaderboard} highlightPlayerId={selfPlayerId} showDeltas />
    </div>
  );
}

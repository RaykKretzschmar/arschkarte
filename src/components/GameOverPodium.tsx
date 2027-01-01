import { useState } from 'react';
import { ChevronDown, ChevronUp, Crown, Home, RotateCcw } from 'lucide-react';
import type { GameAward, LeaderboardEntry, Player, RoundResult } from '../../shared/types.ts';
import { Leaderboard } from './Leaderboard.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface GameOverPodiumProps {
  leaderboard: LeaderboardEntry[];
  awards: GameAward[];
  history: RoundResult[];
  players: Player[];
  endReason: string | null;
  selfPlayerId?: string;
  isHost: boolean;
  onRestart: () => void;
  onExitHome: () => void;
}

export function GameOverPodium({
  leaderboard,
  awards,
  history,
  players,
  endReason,
  selfPlayerId,
  isHost,
  onRestart,
  onExitHome,
}: GameOverPodiumProps) {
  const [showHistory, setShowHistory] = useState(false);
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const winners = leaderboard.filter((e) => e.rank === 1);
  const top3 = leaderboard.slice(0, 3);

  return (
    <div className="space-y-4">
      <div className="ak-paper rounded-2xl p-5 text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#a5731a] bg-[#dca032] text-[#261b08] shadow">
          <Crown className="h-6 w-6" />
        </div>
        <h2 className="ak-display-font text-2xl font-black text-[#22252a]">
          {winners.length > 1 ? 'Geteilter Sieg!' : 'Siegerehrung!'}
        </h2>
        {endReason && <p className="mt-1 text-xs font-semibold text-[#5f5b52]">{endReason}</p>}

        {winners.length > 0 && (
          <p className="mt-2 text-base font-extrabold text-[#2b4f36]">
            {winners.map((w) => w.name).join(' & ')} — {winners[0].totalPoints} Punkte
          </p>
        )}

        {/* Top 3 podium bars */}
        {top3.length > 0 && (
          <div className="mt-5 flex items-end justify-center gap-2.5 pt-2">
            {[top3[1], top3[0], top3[2]].map((entry, slot) => {
              if (!entry) return <div key={slot} className="w-24" />;
              const height = slot === 1 ? 'h-24 bg-[#dca032]' : slot === 0 ? 'h-16 bg-[#c5cbd3]' : 'h-12 bg-[#cd8d60]';
              return (
                <div key={entry.playerId} className="flex w-24 flex-col items-center">
                  <PlayerAvatar
                    avatar={entry.avatar}
                    color={entry.color}
                    name={entry.name}
                    size={slot === 1 ? 'lg' : 'md'}
                    ring={slot === 1}
                  />
                  <span className="mt-1 w-full truncate text-xs font-extrabold text-[#22252a]">
                    {entry.name}
                  </span>
                  <div
                    className={`mt-1 flex w-full flex-col items-center justify-center rounded-t-xl border-2 border-b-0 border-[#22252a]/15 font-black text-[#22252a] shadow-inner ${height}`}
                  >
                    <span className="text-lg">{entry.rank}.</span>
                    <span className="text-[11px]">{entry.totalPoints} Pkt</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fun Awards */}
      {awards.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {awards.map((award) => {
            const names = award.playerIds
              .map((id) => playerMap.get(id)?.name)
              .filter(Boolean)
              .join(', ');
            return (
              <div key={award.id} className="ak-paper-soft rounded-xl p-3 text-center">
                <div className="text-2xl">{award.emoji}</div>
                <div className="text-xs font-black uppercase tracking-wide text-[#2c4c52]">
                  {award.title}
                </div>
                <div className="mt-0.5 truncate text-sm font-extrabold text-[#22252a]">
                  {names}
                </div>
                <div className="text-[11px] font-semibold text-[#6d675b]">
                  {award.valueLabel}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Leaderboard */}
      <Leaderboard
        entries={leaderboard}
        highlightPlayerId={selfPlayerId}
        title="Endstand"
      />

      {/* Round history accordion */}
      {history.length > 0 && (
        <div className="ak-paper-soft rounded-2xl">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="flex w-full items-center justify-between px-4 py-3 text-sm font-extrabold text-[#22252a]"
          >
            <span>Rundenverlauf ({history.length} Runden)</span>
            {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showHistory && (
            <div className="space-y-2 border-t border-[#d7c6a3] px-4 py-3">
              {history.map((round) => {
                const farthest = round.farthestPlayerIds
                  .map((id) => playerMap.get(id)?.name)
                  .filter(Boolean)
                  .join(', ');
                return (
                  <div
                    key={round.roundNumber}
                    className="rounded-xl border border-[#d7c6a3] bg-white/80 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-[#22252a]">
                      <span>Runde {round.roundNumber}</span>
                      {round.solutionRaw && (
                        <span className="text-[#2c4c52]">Lösung: {round.solutionRaw}</span>
                      )}
                    </div>
                    {round.questionText && (
                      <div className="mt-0.5 text-[#5f5b52]">{round.questionText}</div>
                    )}
                    {farthest && (
                      <div className="mt-1 text-[#b7281c]">
                        Arschkarte: <strong>{farthest}</strong>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2">
        {isHost && (
          <button
            type="button"
            onClick={onRestart}
            className="ak-btn-green flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold"
          >
            <RotateCcw className="h-5 w-5" />
            Neue Partie starten
          </button>
        )}
        <button
          type="button"
          onClick={onExitHome}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#f7f0e1]/40 bg-[#2c4c52]/70 px-4 text-sm font-bold text-[#f7f0e1]"
        >
          <Home className="h-4 w-4" />
          Zur Startseite
        </button>
      </div>
    </div>
  );
}

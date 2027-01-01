import { useState } from 'react';
import { ChevronDown, ChevronUp, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../../shared/types.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  highlightPlayerId?: string;
  showDeltas?: boolean;
  title?: string;
}

export function Leaderboard({
  entries,
  highlightPlayerId,
  showDeltas = false,
  title = 'Rangliste',
}: LeaderboardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const maxPoints = Math.max(1, ...entries.map((e) => e.totalPoints));

  return (
    <div className="ak-paper rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#c98d22]" />
          <h3 className="ak-display-font text-lg font-black text-[#22252a]">{title}</h3>
        </div>
        <span className="text-[11px] font-semibold text-[#6d675b]">
          Tippen für Details
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="py-4 text-center text-sm text-[#6d675b]">
          Noch keine Punkte vergeben.
        </p>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => {
            const isExpanded = expandedId === entry.playerId;
            const isSelf = entry.playerId === highlightPlayerId;
            const pct = Math.max(6, Math.round((entry.totalPoints / maxPoints) * 100));

            const rankStyle =
              entry.rank === 1
                ? 'bg-[#dca032] text-[#261b08] border-[#a5731a]'
                : entry.rank === 2
                  ? 'bg-[#d4d8dd] text-[#22252a] border-[#9ba2aa]'
                  : entry.rank === 3
                    ? 'bg-[#cd8d60] text-[#fffaf0] border-[#995f36]'
                    : 'bg-[#ede1c7] text-[#3f3b34] border-[#d7c6a3]';

            return (
              <div
                key={entry.playerId}
                className={`overflow-hidden rounded-xl border transition ${
                  isSelf
                    ? 'border-[#467855] bg-[#eef7f1]'
                    : 'border-[#d7c6a3] bg-white/90'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : entry.playerId)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-black ${rankStyle}`}
                  >
                    {entry.rank}.
                  </span>

                  <PlayerAvatar
                    avatar={entry.avatar}
                    color={entry.color}
                    name={entry.name}
                    size="sm"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold text-[#22252a]">
                        {entry.name}
                      </span>
                      {showDeltas && entry.lastRoundDelta > 0 && (
                        <span className="rounded-full bg-[#467855] px-1.5 py-0.5 text-[10px] font-black text-white">
                          +{entry.lastRoundDelta}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#ede1c7]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${entry.totalPoints > 0 ? pct : 0}%`,
                          backgroundColor: entry.rank === 1 ? '#dca032' : '#467855',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <div className="text-right">
                      <div className="text-base font-black leading-none text-[#22252a]">
                        {entry.totalPoints}
                      </div>
                      <div className="text-[10px] font-semibold uppercase text-[#6d675b]">
                        Pkt
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-[#7a7467]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#7a7467]" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="grid grid-cols-4 gap-1 border-t border-[#d7c6a3]/70 bg-[#f7f0e1]/70 px-2 py-2 text-center text-[11px]">
                    <div>
                      <div className="font-black text-[#2b4f36]">{entry.exactHits}×</div>
                      <div className="text-[10px] text-[#5f5b52]">Exakt</div>
                    </div>
                    <div>
                      <div className="font-black text-[#9e6c13]">{entry.closestHits}×</div>
                      <div className="text-[10px] text-[#5f5b52]">Nächster</div>
                    </div>
                    <div>
                      <div className="font-black text-[#b7281c]">{entry.successfulCards}×</div>
                      <div className="text-[10px] text-[#5f5b52]">Karte +1</div>
                    </div>
                    <div>
                      <div className="font-black text-[#5f5b52]">{entry.timesFarthest}×</div>
                      <div className="text-[10px] text-[#5f5b52]">Daneben</div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { ArrowDownWideNarrow, Ban, Check, Users } from 'lucide-react';
import type { GameVariant, Player } from '../../shared/types.ts';
import { formatGermanNumber } from '../../shared/numberParser.ts';
import { canPlaceCardOnTarget } from '../../shared/validation.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { RedCardBadge } from './RedCardBadge.tsx';
import { triggerHaptic } from '../lib/haptics.ts';

interface RevealedAnswerInfo {
  rawAnswer?: string | null;
  parsedNumeric?: number | null;
}

interface CardPickerGridProps {
  variant: GameVariant;
  players: Player[];
  selfPlayerId: string;
  selectedTargetId: string | null;
  onSelect: (targetPlayerId: string) => void;
  revealedAnswers?: Record<string, RevealedAnswerInfo>;
  disabled?: boolean;
}

export function CardPickerGrid({
  variant,
  players,
  selfPlayerId,
  selectedTargetId,
  onSelect,
  revealedAnswers,
  disabled = false,
}: CardPickerGridProps) {
  const [sortByValue, setSortByValue] = useState(false);

  const hasNumericAnswers = useMemo(() => {
    if (!revealedAnswers) return false;
    return players.some(
      (p) => revealedAnswers[p.id]?.parsedNumeric !== null && revealedAnswers[p.id]?.parsedNumeric !== undefined,
    );
  }, [players, revealedAnswers]);

  const orderedPlayers = useMemo(() => {
    if (!sortByValue || !revealedAnswers) return players;
    return [...players].sort((a, b) => {
      const va = revealedAnswers[a.id]?.parsedNumeric;
      const vb = revealedAnswers[b.id]?.parsedNumeric;
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return va - vb;
    });
  }, [players, sortByValue, revealedAnswers]);

  const handlePick = (targetId: string) => {
    if (disabled) return;
    if (!canPlaceCardOnTarget(variant, selfPlayerId, targetId)) return;
    triggerHaptic(18);
    onSelect(targetId);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
          {variant === 'blind'
            ? 'Wähle, wer am weitesten daneben liegt'
            : 'Antworten sind offen — setze deine Arschkarte'}
        </p>
        {hasNumericAnswers && (
          <button
            type="button"
            onClick={() => setSortByValue((s) => !s)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
              sortByValue
                ? 'border-[#2c4c52] bg-[#2c4c52] text-[#f7f0e1]'
                : 'border-[#d7c6a3] bg-white text-[#4c473e]'
            }`}
          >
            {sortByValue ? (
              <ArrowDownWideNarrow className="h-3 w-3" />
            ) : (
              <Users className="h-3 w-3" />
            )}
            {sortByValue ? 'Nach Wert' : 'Sortieren'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {orderedPlayers.map((p) => {
          const isSelf = p.id === selfPlayerId;
          const allowed = canPlaceCardOnTarget(variant, selfPlayerId, p.id);
          const isSelected = selectedTargetId === p.id;
          const answerInfo = revealedAnswers?.[p.id];

          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled || !allowed}
              onClick={() => handlePick(p.id)}
              className={`relative flex min-h-16 items-center gap-3 overflow-hidden rounded-xl border-2 px-3 py-2.5 text-left transition ${
                isSelected
                  ? 'border-[#dc382a] bg-[#fdebe9] shadow-[0_4px_14px_rgba(220,56,42,0.22)]'
                  : !allowed
                    ? 'cursor-not-allowed border-[#d7c6a3]/70 bg-[#ede1c7]/55 opacity-65'
                    : 'border-[#d7c6a3] bg-white hover:border-[#b9a37a] active:scale-[0.99]'
              }`}
            >
              <PlayerAvatar
                avatar={p.avatar}
                color={p.color}
                name={p.name}
                size="md"
                disconnected={!p.connected}
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-extrabold text-[#22252a]">{p.name}</span>
                  {isSelf && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        allowed
                          ? 'bg-[#e6f2ea] text-[#2b4f36]'
                          : 'bg-[#ede1c7] text-[#6d675b]'
                      }`}
                    >
                      {allowed ? 'Du (möglich)' : 'Du'}
                    </span>
                  )}
                </div>

                {answerInfo !== undefined ? (
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="truncate text-base font-black text-[#2c4c52]">
                      {answerInfo.rawAnswer ?? '–'}
                    </span>
                    {answerInfo.parsedNumeric !== null &&
                      answerInfo.parsedNumeric !== undefined &&
                      answerInfo.rawAnswer !== formatGermanNumber(answerInfo.parsedNumeric) && (
                        <span className="text-[11px] font-semibold text-[#6e6a61]">
                          ({formatGermanNumber(answerInfo.parsedNumeric)})
                        </span>
                      )}
                  </div>
                ) : !allowed ? (
                  <div className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-[#7a7467]">
                    <Ban className="h-3 w-3" /> In Variante 1 gesperrt
                  </div>
                ) : (
                  <div className="mt-0.5 text-xs text-[#6d675b]">
                    {isSelected ? 'Arschkarte liegt hier' : 'Tippen, um Karte zu legen'}
                  </div>
                )}
              </div>

              {isSelected ? (
                <div className="flex shrink-0 items-center gap-1">
                  <RedCardBadge size="sm" animate label="Deine Arschkarte" />
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#dc382a] text-white">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </div>
              ) : !allowed ? (
                <Ban className="h-4 w-4 shrink-0 text-[#9c9484]" />
              ) : (
                <div className="h-9 w-6 shrink-0 rounded-[4px] border-2 border-dashed border-[#d7c6a3]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

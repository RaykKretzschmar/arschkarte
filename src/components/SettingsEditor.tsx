import type { AnswerMode, EndCondition, GameVariant, RoomSettings } from '../../shared/types.ts';

interface SettingsEditorProps {
  settings: RoomSettings;
  onChange: (partial: Partial<RoomSettings>) => void;
  showHostPlaysToggle?: boolean;
  disabled?: boolean;
}

export function SettingsEditor({
  settings,
  onChange,
  showHostPlaysToggle = true,
  disabled = false,
}: SettingsEditorProps) {
  const setVariant = (variant: GameVariant) => {
    if (!disabled) onChange({ variant });
  };

  const setAnswerMode = (answerMode: AnswerMode) => {
    if (!disabled) onChange({ answerMode });
  };

  const setEndConditionType = (type: EndCondition['type']) => {
    if (disabled) return;
    if (type === 'free') onChange({ endCondition: { type: 'free' } });
    if (type === 'points') onChange({ endCondition: { type: 'points', target: 15 } });
    if (type === 'rounds') onChange({ endCondition: { type: 'rounds', target: 10 } });
    if (type === 'duration') onChange({ endCondition: { type: 'duration', minutes: 30 } });
  };

  return (
    <div className="space-y-4">
      {/* Variant */}
      <div>
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
          Spielvariante
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setVariant('blind')}
            className={`rounded-xl border-2 p-2.5 text-left transition ${
              settings.variant === 'blind'
                ? 'border-[#467855] bg-[#e6f2ea] text-[#1e3826]'
                : 'border-[#d7c6a3] bg-white/80 text-[#3f3b34]'
            }`}
          >
            <div className="text-sm font-extrabold">Variante 1</div>
            <div className="text-[11px] leading-snug opacity-80">
              Blind setzen (nicht auf sich selbst)
            </div>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setVariant('open')}
            className={`rounded-xl border-2 p-2.5 text-left transition ${
              settings.variant === 'open'
                ? 'border-[#467855] bg-[#e6f2ea] text-[#1e3826]'
                : 'border-[#d7c6a3] bg-white/80 text-[#3f3b34]'
            }`}
          >
            <div className="text-sm font-extrabold">Variante 2</div>
            <div className="text-[11px] leading-snug opacity-80">
              Offen nach Antwort (auch selbst)
            </div>
          </button>
        </div>
      </div>

      {/* Answer Mode */}
      <div>
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
          Antwort-Eingabe
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setAnswerMode('digital')}
            className={`rounded-xl border-2 p-2.5 text-left transition ${
              settings.answerMode === 'digital'
                ? 'border-[#2c4c52] bg-[#dfecef] text-[#1c3337]'
                : 'border-[#d7c6a3] bg-white/80 text-[#3f3b34]'
            }`}
          >
            <div className="text-sm font-extrabold">Digital</div>
            <div className="text-[11px] leading-snug opacity-80">
              Auto-Auswertung für Zahlen
            </div>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setAnswerMode('cards_only')}
            className={`rounded-xl border-2 p-2.5 text-left transition ${
              settings.answerMode === 'cards_only'
                ? 'border-[#2c4c52] bg-[#dfecef] text-[#1c3337]'
                : 'border-[#d7c6a3] bg-white/80 text-[#3f3b34]'
            }`}
          >
            <div className="text-sm font-extrabold">Nur Karte</div>
            <div className="text-[11px] leading-snug opacity-80">
              Antworten mündlich/Papier
            </div>
          </button>
        </div>
      </div>

      {/* End Condition */}
      <div>
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
          Spielende
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: 'free', label: 'Offen' },
              { id: 'points', label: 'Punkte' },
              { id: 'rounds', label: 'Runden' },
              { id: 'duration', label: 'Zeit' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => setEndConditionType(item.id)}
              className={`min-h-10 rounded-lg border text-xs font-bold transition ${
                settings.endCondition.type === item.id
                  ? 'border-[#a5731a] bg-[#f4d892] text-[#261b08]'
                  : 'border-[#d7c6a3] bg-white/80 text-[#4c473e]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {settings.endCondition.type === 'points' && (
          <div className="mt-2 flex items-center justify-between rounded-lg border border-[#d7c6a3] bg-white/80 px-3 py-2">
            <span className="text-xs font-semibold text-[#3f3b34]">Zielpunktzahl</span>
            <input
              type="number"
              min={5}
              max={100}
              disabled={disabled}
              value={settings.endCondition.target}
              onChange={(e) =>
                onChange({
                  endCondition: { type: 'points', target: Number(e.target.value) || 15 },
                })
              }
              className="w-20 rounded-lg border border-[#d7c6a3] bg-[#f7f0e1] px-2 py-1 text-center font-bold text-[#22252a]"
            />
          </div>
        )}

        {settings.endCondition.type === 'rounds' && (
          <div className="mt-2 flex items-center justify-between rounded-lg border border-[#d7c6a3] bg-white/80 px-3 py-2">
            <span className="text-xs font-semibold text-[#3f3b34]">Anzahl Runden</span>
            <input
              type="number"
              min={1}
              max={50}
              disabled={disabled}
              value={settings.endCondition.target}
              onChange={(e) =>
                onChange({
                  endCondition: { type: 'rounds', target: Number(e.target.value) || 10 },
                })
              }
              className="w-20 rounded-lg border border-[#d7c6a3] bg-[#f7f0e1] px-2 py-1 text-center font-bold text-[#22252a]"
            />
          </div>
        )}

        {settings.endCondition.type === 'duration' && (
          <div className="mt-2 flex items-center justify-between rounded-lg border border-[#d7c6a3] bg-white/80 px-3 py-2">
            <span className="text-xs font-semibold text-[#3f3b34]">Spieldauer (Min.)</span>
            <input
              type="number"
              min={5}
              max={180}
              disabled={disabled}
              value={settings.endCondition.minutes}
              onChange={(e) =>
                onChange({
                  endCondition: { type: 'duration', minutes: Number(e.target.value) || 30 },
                })
              }
              className="w-20 rounded-lg border border-[#d7c6a3] bg-[#f7f0e1] px-2 py-1 text-center font-bold text-[#22252a]"
            />
          </div>
        )}
      </div>

      {/* Host plays toggle */}
      {showHostPlaysToggle && (
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#d7c6a3] bg-white/80 px-3 py-2.5">
          <div>
            <div className="text-sm font-bold text-[#22252a]">Spielleitung spielt mit</div>
            <div className="text-[11px] text-[#5f5b52]">
              Ausschalten, wenn jemand nur moderiert &amp; vorliest
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.hostPlays}
            disabled={disabled}
            onChange={(e) => onChange({ hostPlays: e.target.checked })}
            className="h-5 w-5 accent-[#467855]"
          />
        </label>
      )}
    </div>
  );
}

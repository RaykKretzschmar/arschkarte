import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="ak-paper animate-fade-up max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="ak-display-font text-xl font-black text-[#22252a]">Spielregeln</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d7c6a3] bg-[#ede1c7] text-[#22252a]"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-[#2c2925]">
          <section className="rounded-xl border border-[#d7c6a3] bg-white/80 p-3.5">
            <h3 className="mb-1.5 font-extrabold text-[#2c4c52]">Punktevergabe</h3>
            <ul className="space-y-1.5">
              <li className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 w-7 shrink-0 items-center justify-center rounded bg-[#467855] text-xs font-black text-white">
                  +3
                </span>
                <span>Komplett richtige Antwort (Exakt-Treffer)</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 w-7 shrink-0 items-center justify-center rounded bg-[#dca032] text-xs font-black text-[#261b08]">
                  +2
                </span>
                <span>Am nächsten an der korrekten Lösung</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 w-7 shrink-0 items-center justify-center rounded bg-[#dc382a] text-xs font-black text-white">
                  +1
                </span>
                <span>
                  Deine <strong>Arschkarte</strong> liegt auf dem Spieler, der am weitesten
                  daneben lag
                </span>
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <div>
              <h3 className="font-extrabold text-[#2c4c52]">Variante 1 – Blind setzen</h3>
              <p>
                Nach der Frage gibt jeder verdeckt seine Antwort ab und legt seine Arschkarte
                auf einen anderen Spieler. <strong>Auf sich selbst zu setzen ist verboten.</strong>
              </p>
            </div>
            <div>
              <h3 className="font-extrabold text-[#2c4c52]">Variante 2 – Offen setzen</h3>
              <p>
                Zuerst werden alle Antworten abgegeben und gemeinsam aufgedeckt. Danach setzt
                jeder seine Arschkarte. Hier darfst du sie <strong>auch auf dich selbst</strong>{' '}
                setzen!
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-[#d7c6a3] bg-[#ede1c7]/60 p-3 text-xs text-[#444038]">
            <strong>Gleichstände:</strong> Liegen zwei Antworten gleich nah an der Lösung (z.&nbsp;B.
            2 und 6 bei Lösung 4), erhalten beide <strong>+2 Punkte</strong>. Liegen zwei Antworten
            gleich weit daneben, zählen beide als am weitesten entfernt und alle Karten auf eine
            der beiden erhalten <strong>+1 Punkt</strong>.
          </section>

          <p className="text-center text-[11px] text-[#7a7467]">
            Originalspiel: Arschkarte © Kylskåpspoesi AB, Schweden
          </p>
        </div>
      </div>
    </div>
  );
}

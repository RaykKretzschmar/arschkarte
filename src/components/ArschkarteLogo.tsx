interface ArschkarteLogoProps {
  compact?: boolean;
}

export function ArschkarteLogo({ compact = false }: ArschkarteLogoProps) {
  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 select-none">
        <div
          className="relative flex h-8 w-6 items-center justify-center rounded-[4px] border border-[#f7f0e1] bg-gradient-to-br from-[#e64436] to-[#b82419] shadow-md"
          style={{ transform: 'rotate(8deg)' }}
        >
          <span className="h-2 w-2 rotate-45 bg-[#f7f0e1]/90" />
        </div>
        <span className="ak-display-font text-lg font-black tracking-wide text-[#f7f0e1] drop-shadow">
          ARSCHKARTE
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center select-none">
      <div className="relative flex items-center justify-center">
        {/* Vintage gold sunburst medallion */}
        <svg
          width="112"
          height="112"
          viewBox="0 0 112 112"
          className="drop-shadow-lg"
          aria-hidden="true"
        >
          <circle
            cx="56"
            cy="56"
            r="50"
            fill="#2b4b52"
            stroke="#dca032"
            strokeWidth="4"
            strokeDasharray="6 4"
          />
          <circle cx="56" cy="56" r="43" fill="#2b4b52" stroke="#f7f0e1" strokeWidth="2.5" />
          <g stroke="#f7f0e1" strokeOpacity="0.14" strokeWidth="1.5">
            {Array.from({ length: 16 }).map((_, i) => {
              const angle = (i * 22.5 * Math.PI) / 180;
              return (
                <line
                  key={i}
                  x1={56 + Math.cos(angle) * 14}
                  y1={56 + Math.sin(angle) * 14}
                  x2={56 + Math.cos(angle) * 41}
                  y2={56 + Math.sin(angle) * 41}
                />
              );
            })}
          </g>
        </svg>

        {/* Signature tilted red card */}
        <div
          className="absolute flex h-[74px] w-[48px] flex-col items-center justify-between rounded-[7px] border-2 border-[#f7f0e1] bg-gradient-to-br from-[#e7483a] to-[#b52217] p-1 shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
          style={{ transform: 'rotate(11deg)' }}
        >
          <span className="h-1 w-4 rounded-full bg-[#f0d07b]/70" />
          <span className="h-3.5 w-3.5 rotate-45 rounded-[1px] bg-[#f7f0e1]/90" />
          <span className="h-1 w-4 rounded-full bg-[#f0d07b]/70" />
        </div>
      </div>

      {/* Ribbon banner */}
      <div className="relative -mt-3 inline-flex flex-col items-center">
        <div className="rounded-lg border-2 border-[#2b4f36] bg-[#467855] px-5 py-1.5 shadow-[0_4px_0_#2b4f36,0_10px_24px_rgba(0,0,0,0.35)]">
          <h1 className="ak-display-font text-3xl font-black tracking-[0.06em] text-[#f7f0e1] drop-shadow-sm sm:text-4xl">
            ARSCHKARTE
          </h1>
        </div>
        <div className="-mt-1.5 rounded-full border border-[#a5731a] bg-[#dca032] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#261b08] shadow">
          Digitale Karte &amp; Rangliste
        </div>
      </div>
    </div>
  );
}

interface RedCardBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  animate?: boolean;
  label?: string;
  count?: number;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<RedCardBadgeProps['size']>, string> = {
  xs: 'h-6 w-4 rounded-[3px] border',
  sm: 'h-9 w-6 rounded-[4px] border-[1.5px]',
  md: 'h-14 w-10 rounded-[6px] border-2',
  lg: 'h-20 w-14 rounded-[8px] border-2',
};

export function RedCardBadge({
  size = 'sm',
  animate = false,
  label,
  count,
  className = '',
}: RedCardBadgeProps) {
  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center border-[#f7f0e1] bg-gradient-to-br from-[#e7483a] to-[#b52217] shadow-[0_4px_10px_rgba(120,18,12,0.45)] select-none ${SIZE_CLASSES[size]} ${animate ? 'animate-card-deal' : ''} ${className}`}
      style={animate ? undefined : { transform: 'rotate(8deg)' }}
      aria-label={label ?? 'Arschkarte'}
    >
      <div className="absolute inset-[2px] rounded-[2px] border border-[#f0d07b]/55" />
      {count !== undefined && count > 1 ? (
        <span className="relative text-[11px] font-black text-[#fffaf0] drop-shadow-sm">
          ×{count}
        </span>
      ) : (
        <span
          className={`relative rotate-45 bg-[#f7f0e1]/90 ${
            size === 'xs'
              ? 'h-1.5 w-1.5'
              : size === 'sm'
                ? 'h-2 w-2'
                : size === 'md'
                  ? 'h-3 w-3'
                  : 'h-4 w-4'
          }`}
        />
      )}
    </div>
  );
}

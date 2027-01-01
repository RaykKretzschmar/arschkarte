interface PlayerAvatarProps {
  avatar: string;
  color: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ring?: boolean;
  disconnected?: boolean;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-sm',
  sm: 'h-9 w-9 text-lg',
  md: 'h-11 w-11 text-xl',
  lg: 'h-14 w-14 text-3xl',
};

export function PlayerAvatar({
  avatar,
  color,
  name,
  size = 'md',
  ring = false,
  disconnected = false,
}: PlayerAvatarProps) {
  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border-2 border-[#f7f0e1] shadow-sm select-none ${SIZE_MAP[size]} ${
        ring ? 'ring-2 ring-[#dca032] ring-offset-1 ring-offset-[#f7f0e1]' : ''
      } ${disconnected ? 'opacity-55 grayscale-[35%]' : ''}`}
      style={{ backgroundColor: color }}
      title={name}
      aria-label={name ?? avatar}
    >
      <span className="leading-none">{avatar}</span>
      {disconnected && (
        <span
          className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#f7f0e1] bg-[#d97706]"
          title="Verbindung unterbrochen"
        />
      )}
    </div>
  );
}

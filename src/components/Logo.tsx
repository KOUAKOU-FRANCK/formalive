export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="fl-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8a8ff8" />
          <stop offset="1" stopColor="#4f4fdc" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="20" fill="url(#fl-ring)" />
      <path
        d="M15 11.5h7.5a8.5 8.5 0 0 1 0 17H15a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"
        fill="#fff"
      />
    </svg>
  );
}

export function Logo({ size = 36, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span
        className={`font-semibold tracking-tight ${light ? "text-white" : "text-ink"}`}
        style={{ fontSize: size * 0.72 }}
      >
        Forma<span className={light ? "text-brand-300" : "text-brand-500"}>Live</span>
      </span>
    </span>
  );
}

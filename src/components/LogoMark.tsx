export function LogoMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={light ? '#1b355c' : '#0f2544'}
        />
        <path
          d="M16 6.5L24.5 24H20.8L16 13.7L11.2 24H7.5L16 6.5Z"
          fill="#F4C430"
        />
        <circle cx="16" cy="21" r="2.2" fill="#FFFFFF" />
      </svg>
      <span
        className={`font-display text-lg font-extrabold tracking-tight ${
          light ? 'text-white' : 'text-[#0f2544]'
        }`}
      >
        PontoAlfa
      </span>
    </span>
  );
}

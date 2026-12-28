interface TikiLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
}

/**
 * Crisp transparent PNG TIKI logo — zero rectangular white box!
 * - On dark/themed backgrounds: uses white-outlined authentic blue+red PNG so every letter pops clearly.
 * - On light backgrounds: uses pure transparent original blue+red PNG.
 */
export function TikiLogo({
  variant = 'light',
  size = 'md',
  showSubtitle = false,
}: TikiLogoProps) {
  const isDark = variant === 'dark';

  const heightClass =
    size === 'sm'
      ? 'h-8'
      : size === 'lg'
        ? 'h-12'
        : 'h-9';

  const src = isDark
    ? '/assets/tiki-logo-darkbg.png'
    : '/assets/tiki-logo-lightbg.png';

  return (
    <div className="inline-flex items-center gap-3 select-none shrink-0">
      <img
        src={src}
        alt="Logo TIKI"
        referrerPolicy="no-referrer"
        className={`${heightClass} w-auto object-contain select-none pointer-events-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.28)]`}
      />

      {showSubtitle && (
        <div
          className={`flex flex-col leading-tight border-l pl-3 ${
            isDark ? 'border-white/30' : 'border-slate-300/80'
          }`}
        >
          <span
            className={`text-[11px] font-bold tracking-[0.04em] whitespace-nowrap ${
              isDark ? 'text-white/95' : 'text-[#002B7F]'
            }`}
          >
            PT. TIKI IRHANA BERKAH
          </span>
          <span
            className={`text-[10px] font-medium whitespace-nowrap ${
              isDark ? 'text-blue-200' : 'text-slate-500'
            }`}
          >
            #PaketmuDuniaku
          </span>
        </div>
      )}
    </div>
  );
}

interface TikiLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
}

/**
 * Official TIKI national logo — zero white sticker outline ("list"), zero box.
 * - On dark/themed backgrounds: uses clean reverse solid-white monochrome PNG per national brand guidelines.
 * - On light backgrounds: uses clean original blue+red PNG.
 */
export function TikiLogo({
  variant = 'light',
  size = 'md',
  showSubtitle = false,
}: TikiLogoProps) {
  const isDark = variant === 'dark';

  // Proportioned for the wide 5:1 horizontal logo (520×105) so it stays crisp and never oversized
  const heightClass =
    size === 'sm'
      ? 'h-5'
      : size === 'lg'
        ? 'h-7'
        : 'h-6';

  const src = isDark
    ? '/assets/tiki-logo-white.png'
    : '/assets/tiki-logo-lightbg.png';

  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <img
        src={src}
        alt="Logo TIKI"
        referrerPolicy="no-referrer"
        className={`${heightClass} w-auto object-contain select-none pointer-events-none`}
      />

      {showSubtitle && (
        <div
          className={`flex flex-col leading-tight border-l pl-2.5 ${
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

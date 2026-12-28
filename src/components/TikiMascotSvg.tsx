import type { HolidayPalette, HolidayRouteKey, HolidayTheme } from '../lib/holidayTheme';
import { getMascotSrcForTheme, type MascotSlot } from '../lib/mascotAssets';

interface TikiMascotSvgProps {
  route?: HolidayRouteKey;
  palette?: HolidayPalette;
  theme?: HolidayTheme | null;
  slot?: MascotSlot;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Official 3D Mas TIKI Mascot renderer (transparent PNG from TIKI's official 3D asset pack).
 * Automatically adapts costume/pose based on active major holiday, month, menu route, and slot.
 */
export function TikiMascotSvg({
  route = 'dashboard',
  theme = null,
  slot = 'banner',
  size = 'md',
  className = '',
}: TikiMascotSvgProps) {
  const src = getMascotSrcForTheme(theme, route, slot);

  const sizeClass =
    size === 'xs'
      ? 'h-9 w-auto max-w-[44px]'
      : size === 'sm'
        ? 'h-12 w-auto max-w-[60px]'
        : size === 'lg'
          ? 'h-[82px] w-auto max-w-[104px]'
          : 'h-[66px] w-auto max-w-[88px]';

  return (
    <img
      src={src}
      alt="Maskot 3D Mas TIKI"
      referrerPolicy="no-referrer"
      draggable={false}
      className={`${sizeClass} object-contain shrink-0 select-none pointer-events-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.34)] ${className}`}
    />
  );
}

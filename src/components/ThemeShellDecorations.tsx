import type { HolidayRouteKey, HolidayTheme } from '../lib/holidayTheme';
import type { WeatherAtmosphere } from '../lib/weather';
import { getHolidayTitleFontClass, getThemeOrnaments } from '../lib/mascotAssets';
import { TikiMascotSvg } from './TikiMascotSvg';
import { TikiLogo } from './TikiLogo';
import { WeatherAmbientOverlay } from './WeatherAmbientOverlay';
import { MarqueeText } from './MarqueeText';

/**
 * Full-viewport ambient themed canvas behind the main workspace (center & side edges).
 * - During MAJOR HOLIDAYS (isHoliday !== false): lively festive aurora, soaring 3D Mas TIKI plane,
 *   drifting celebratory sparkles & route pattern.
 * - During NORMAL MONTHS (isHoliday === false): calm, clean tinted backdrop with subtle gentle aurora
 *   so daily accounting stays focused and uncluttered.
 */
export function ThemeAmbientBackdrop({
  theme,
  route,
  weatherAtmosphere = 'sunny',
  hasWeather = false,
}: {
  theme: HolidayTheme;
  route: HolidayRouteKey;
  weatherAtmosphere?: WeatherAtmosphere;
  hasWeather?: boolean;
}) {
  const { primary, secondary, tertiary } = theme.palette;
  const isHoliday = theme.isHoliday !== false;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden no-print"
      aria-hidden="true"
    >
      {/* Subtle themed base tint across center & side margins */}
      <div
        className={`absolute inset-0 ${isHoliday ? 'opacity-[0.15]' : 'opacity-[0.09]'}`}
        style={{
          background: `radial-gradient(ellipse 65% 42% at 15% 18%, ${primary} 0%, transparent 70%),
                       radial-gradient(ellipse 58% 44% at 88% 36%, ${secondary} 0%, transparent 72%),
                       radial-gradient(ellipse 62% 38% at 50% 92%, ${tertiary} 0%, transparent 70%)`,
        }}
      />

      {/* Soft aurora glow orbs on side edges */}
      <div
        className={`${isHoliday ? 'tiki-aurora-drift opacity-[0.18]' : 'opacity-[0.10]'} absolute -top-24 -left-20 w-[340px] h-[340px] rounded-full blur-3xl`}
        style={{ background: primary }}
      />
      <div
        className={`${isHoliday ? 'tiki-aurora-drift-delay opacity-[0.16]' : 'opacity-[0.09]'} absolute top-1/3 -right-24 w-[380px] h-[380px] rounded-full blur-3xl`}
        style={{ background: secondary }}
      />

      {/* Festive extras ONLY during major holidays */}
      {isHoliday && (
        <>
          <svg className="absolute inset-0 w-full h-full opacity-[0.07]" preserveAspectRatio="none">
            <defs>
              <pattern id={`tiki-route-grid-${route}`} width="160" height="160" patternUnits="userSpaceOnUse">
                <path d="M 0 120 Q 80 40 160 120" fill="none" stroke="#002B7F" strokeWidth="1.2" strokeDasharray="4 8" />
                <circle cx="80" cy="78" r="2.2" fill={primary} />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#tiki-route-grid-${route})`} />
          </svg>

          {/* Soaring 3D Mas TIKI airplane gliding across upper background like an ad */}
          <div className="tiki-ad-fly absolute top-20 left-0 opacity-45">
            <img
              src="/assets/mascot/mas_tiki_20.png"
              alt=""
              referrerPolicy="no-referrer"
              className="h-14 w-auto object-contain drop-shadow-md"
            />
          </div>

          {/* Tasteful holiday sparkles on far outer margins */}
          <div
            className="tiki-edge-float absolute bottom-[24%] left-4 hidden 2xl:block w-3 h-3 rounded-full opacity-50"
            style={{ background: primary }}
          />
          <div
            className="tiki-edge-float-alt absolute top-[40%] right-5 hidden 2xl:block w-2.5 h-2.5 rotate-45 opacity-50"
            style={{ background: tertiary }}
          />
        </>
      )}

      {/* Live weather atmosphere blended seamlessly with the holiday/monthly theme */}
      <WeatherAmbientOverlay atmosphere={weatherAtmosphere} hasWeather={hasWeather} />
    </div>
  );
}

/**
 * Unified commercial-ad showcase strip replacing plain white #PaketmuDuniaku bars.
 * Features real official 3D Mas TIKI driving/flying across the highway track,
 * transparent PNG TIKI logo, official sub-brand ornament stickers, and themed copyright footer.
 */
export function ThemeBottomShowcase({
  theme,
  route,
  weatherOverlay = 'transparent',
  weatherLabel,
}: {
  theme: HolidayTheme;
  route: HolidayRouteKey;
  weatherOverlay?: string;
  weatherLabel?: string;
}) {
  const { primary, secondary, light } = theme.palette;
  const copy = theme.routeCopy[route] || theme.routeCopy.dashboard;
  const isHoliday = theme.isHoliday !== false;
  const ornaments = getThemeOrnaments(theme);
  const titleFontClass = getHolidayTitleFontClass(theme);

  const marqueeItems = [
    '#PaketmuDuniaku',
    'TIKI Lebih Mudah Kirim Paket',
    'Antar Kota, Daerah & Pelosok Nusantara',
    'Pengiriman Lintas Negara',
    theme.badgeText,
    ...(weatherLabel ? [weatherLabel] : []),
    copy.title,
  ];

  return (
    <div className="relative z-10 mt-auto no-print">
      <div
        className={`relative overflow-hidden mx-3 sm:mx-4 lg:mx-5 mb-3 rounded-2xl border shadow-md ${
          isHoliday ? 'tiki-gradient-flow' : ''
        } ${theme.bannerBgClass} ${theme.bannerBorderClass}`}
      >
        {/* Subtle live weather tint harmonized over the banner theme */}
        {weatherOverlay && weatherOverlay !== 'transparent' && (
          <div
            className="pointer-events-none absolute inset-0 z-0"
            style={{ background: weatherOverlay }}
            aria-hidden="true"
          />
        )}
        {/* Diagonal glossy light sheen */}
        <div
          className={`tiki-ad-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 ${
            isHoliday ? 'opacity-28' : 'opacity-14'
          }`}
          style={{
            background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.65) 50%, transparent 100%)',
          }}
          aria-hidden="true"
        />

        {/* Upper row: Transparent PNG TIKI logo + tagline + official ornament badges + 3D Mas TIKI */}
        <div className="relative z-10 px-5 pt-3.5 pb-2.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <TikiLogo variant="dark" size="sm" />
            <div className="min-w-0 border-l border-white/25 pl-3">
              <p className={`text-xs sm:text-sm font-extrabold tracking-tight ${titleFontClass} ${theme.titleClass}`}>
                #PaketmuDuniaku
              </p>
              <p className={`text-[11px] font-medium ${theme.subtitleClass}`}>
                <MarqueeText>TIKI Lebih Mudah Kirim Paket · {theme.badgeText}</MarqueeText>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Official TIKI ornament badges (clean & spaced, never cluttered) */}
            <div className="hidden md:flex items-center gap-2.5 pr-1">
              {ornaments.map((orn) => (
                <img
                  key={orn.src}
                  src={orn.src}
                  alt={orn.alt}
                  referrerPolicy="no-referrer"
                  className="h-7 w-auto object-contain opacity-95 drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]"
                />
              ))}
            </div>
            <TikiMascotSvg
              route={route}
              theme={theme}
              slot="footer"
              size="md"
              className="tiki-mascot-bob"
            />
          </div>
        </div>

        {/* Synchronized orderly convoy track — mascots share one speed & fixed spacing so they never collide */}
        <div className="relative z-10 h-16 overflow-hidden border-y border-white/15 bg-black/15">
          <div
            className="absolute inset-x-0 bottom-2 border-b-2 border-dashed opacity-35"
            style={{ borderColor: light }}
          />
          <div className="tiki-ad-convoy h-full">
            {[0, 1].map((dup) => (
              <div
                key={dup}
                className="w-1/2 shrink-0 h-full flex items-end justify-around px-10 sm:px-16"
                aria-hidden={dup === 1 ? true : undefined}
              >
                {/* Road lane: 3D Mas TIKI Cargo Truck */}
                <div className="tiki-convoy-bob-road pb-0.5 shrink-0">
                  <img
                    src="/assets/mascot/mas_tiki_21.png"
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-12 w-auto object-contain drop-shadow-lg"
                  />
                </div>
                {/* Upper sky lane: 3D Mas TIKI Airplane */}
                <div className="tiki-convoy-bob-air mb-3.5 shrink-0 opacity-95">
                  <img
                    src="/assets/mascot/mas_tiki_20.png"
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-10 w-auto object-contain drop-shadow-md"
                  />
                </div>
                {/* Upper express lane (major holidays): 3D Mas TIKI Superhero Courier */}
                {isHoliday && (
                  <div
                    className="tiki-convoy-bob-air mb-3 shrink-0 opacity-95"
                    style={{ animationDelay: '-1.4s' }}
                  >
                    <img
                      src="/assets/mascot/mas_tiki_29.png"
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-9 w-auto object-contain drop-shadow-md"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Smooth looping kinetic brand marquee */}
        <div className="relative z-10 overflow-hidden py-2 bg-black/25">
          <div className="tiki-ad-marquee items-center gap-8 text-[11px] font-semibold tracking-wide text-white/90">
            {[...marqueeItems, ...marqueeItems].map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-3 whitespace-nowrap">
                <span>{item}</span>
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: idx % 2 === 0 ? primary : secondary }}
                />
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Seamless themed copyright footer */}
      <footer
        className={`relative overflow-hidden px-4 sm:px-6 lg:px-8 py-3 border-t text-center text-[11px] font-medium ${theme.sidebarBgClass} ${theme.bannerBorderClass} ${theme.sidebarSubtextClass}`}
      >
        <div
          className="absolute inset-x-0 top-0 h-[2px] tiki-gradient-flow"
          style={{ background: theme.accentGradientStyle }}
          aria-hidden="true"
        />
        <span>© {new Date().getFullYear()} by Fariz Naim · PT. TIKI IRHANA BERKAH · Agen Utama Kota Palu</span>
      </footer>
    </div>
  );
}

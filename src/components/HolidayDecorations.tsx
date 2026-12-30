import { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Eye, EyeOff } from 'lucide-react';
import type { HolidayMotif, HolidayRouteKey, HolidayTheme } from '../lib/holidayTheme';
import { buildRouteQuotePool } from '../lib/holidayQuotes';
import {
  getHolidayTitleFontClass,
  getMenuMascotPlacement,
} from '../lib/mascotAssets';
import { TikiMascotSvg } from './TikiMascotSvg';
import { MarqueeText } from './MarqueeText';

function Sparkle({
  cx,
  cy,
  size = 6,
  fill,
  className = '',
}: {
  cx: number;
  cy: number;
  size?: number;
  fill: string;
  className?: string;
}) {
  const s = size;
  const inner = s * 0.28;
  const d = `M ${cx} ${cy - s} L ${cx + inner} ${cy - inner} L ${cx + s} ${cy} L ${cx + inner} ${cy + inner} L ${cx} ${cy + s} L ${cx - inner} ${cy + inner} L ${cx - s} ${cy} L ${cx - inner} ${cy - inner} Z`;
  return <path d={d} fill={fill} className={className} />;
}

function FireworkBurst({
  cx,
  cy,
  r = 18,
  color,
  coreColor,
  className = 'holiday-burst',
}: {
  cx: number;
  cy: number;
  r?: number;
  color: string;
  coreColor: string;
  className?: string;
}) {
  const rays = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return (
    <g className={className}>
      {rays.map((deg, idx) => {
        const rad = (deg * Math.PI) / 180;
        const inner = idx % 2 === 0 ? r * 0.34 : r * 0.48;
        const outer = idx % 2 === 0 ? r : r * 0.72;
        return (
          <line
            key={deg}
            x1={cx + Math.cos(rad) * inner}
            y1={cy + Math.sin(rad) * inner}
            x2={cx + Math.cos(rad) * outer}
            y2={cy + Math.sin(rad) * outer}
            stroke={color}
            strokeWidth={idx % 2 === 0 ? 1.8 : 1.2}
            strokeLinecap="round"
            opacity={idx % 2 === 0 ? 0.92 : 0.7}
          />
        );
      })}
      <circle cx={cx} cy={cy} r={r * 0.16} fill={coreColor} />
    </g>
  );
}

function HangingLantern({
  x,
  height = 24,
  bodyColor,
  trimColor,
  className = 'holiday-sway',
}: {
  x: number;
  height?: number;
  bodyColor: string;
  trimColor: string;
  className?: string;
}) {
  return (
    <g className={className}>
      <line x1={x} y1={0} x2={x} y2={height} stroke={trimColor} strokeWidth="1.2" opacity="0.85" />
      <rect x={x - 5} y={height} width={10} height={3} rx={1} fill={trimColor} />
      <ellipse cx={x} cy={height + 11} rx={9} ry={8.5} fill={bodyColor} stroke={trimColor} strokeWidth="1.1" />
      <ellipse cx={x} cy={height + 11} rx={4} ry={8.5} fill="none" stroke={trimColor} strokeWidth="0.8" opacity="0.7" />
      <rect x={x - 4} y={height + 19} width={8} height={2.5} rx={1} fill={trimColor} />
      <line x1={x} y1={height + 21.5} x2={x} y2={height + 28} stroke={trimColor} strokeWidth="1.3" />
    </g>
  );
}

function RouteScenicAccent({ theme, route }: { theme: HolidayTheme; route: HolidayRouteKey }) {
  const { primary, secondary, tertiary, light } = theme.palette;
  const isIslamic =
    theme.motif === 'lebaran' ||
    theme.motif === 'ramadhan' ||
    theme.motif === 'iduladha' ||
    theme.motif === 'islami' ||
    theme.motif === 'maulid' ||
    theme.motif === 'isramikraj';
  const isLanternTheme = isIslamic || theme.motif === 'imlek' || theme.motif === 'waisak';
  const isHoliday = theme.isHoliday !== false;

  // Normal monthly themes stay calm, clean & minimal (never cluttered)
  if (!isHoliday) {
    return (
      <svg viewBox="0 0 180 72" className="w-[130px] lg:w-[165px] h-[64px] shrink-0 opacity-90" aria-hidden="true">
        <path
          d="M12 50 Q90 8 168 42"
          fill="none"
          stroke={primary}
          strokeWidth="1.6"
          strokeDasharray="4 5"
          opacity="0.65"
        />
        <circle cx="22" cy="46" r="3.5" fill={secondary} className="tiki-pin-hop" />
        <circle cx="158" cy="40" r="3.5" fill={primary} className="tiki-pin-hop-delay" />
        <Sparkle cx={94} cy={22} size={5} fill={light} className="holiday-twinkle-slow" />
      </svg>
    );
  }

  // Festive holiday scenic accents (richer ONLY during major holidays!)
  switch (route) {
    case 'dashboard':
      return (
        <svg viewBox="0 0 210 76" className="w-[150px] lg:w-[195px] h-[68px] shrink-0" aria-hidden="true">
          {isIslamic ? (
            <>
              <HangingLantern x={42} height={10} bodyColor={primary} trimColor={light} />
              <path d="M108 12 A20 20 0 1 0 117 52 A15 15 0 1 1 108 12 Z" fill={primary} className="holiday-float" />
              <HangingLantern x={174} height={14} bodyColor={secondary} trimColor={primary} />
            </>
          ) : theme.motif === 'hutri' || theme.motif === 'pancasila' || theme.motif === 'kebangkitan' || theme.motif === 'kesaktian' ? (
            <>
              <path d="M0 12 Q105 32 210 12" fill="none" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.85" />
              {[18, 56, 94, 132, 170].map((x, idx) => (
                <polygon
                  key={x}
                  points={`${x},${15 + (idx % 2) * 4} ${x + 26},${17 + (idx % 2) * 3} ${x + 12},${38 + (idx % 2) * 4}`}
                  fill={idx % 2 === 0 ? '#FFFFFF' : '#EF4444'}
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                />
              ))}
            </>
          ) : theme.motif === 'hut_tiki' ? (
            <>
              <FireworkBurst cx={44} cy={26} r={18} color="#FACC15" coreColor="#FFFFFF" />
              <FireworkBurst cx={166} cy={24} r={16} color="#38BDF8" coreColor="#FFFFFF" className="holiday-burst-delay" />
              <text
                x="105"
                y="54"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="26"
                fontWeight="900"
                letterSpacing="1"
                opacity="0.3"
                fontFamily="Righteous, sans-serif"
              >
                {Number(theme.yearLabel) ? `${Number(theme.yearLabel) - 1970}th` : 'TIKI'}
              </text>
            </>
          ) : theme.motif === 'imlek' ? (
            <>
              <HangingLantern x={54} height={8} bodyColor="#DC2626" trimColor={primary} />
              <HangingLantern x={118} height={20} bodyColor="#EF4444" trimColor={primary} />
              <HangingLantern x={176} height={10} bodyColor="#DC2626" trimColor={primary} />
            </>
          ) : theme.motif === 'batik' || theme.motif === 'kartini' ? (
            <>
              {[42, 92, 142].map((cx) => (
                <g key={cx} opacity="0.65">
                  <circle cx={cx} cy={26} r={11} fill="none" stroke={primary} strokeWidth="1.2" />
                  <circle cx={cx} cy={50} r={11} fill="none" stroke={primary} strokeWidth="1.2" />
                  <circle cx={cx - 11} cy={38} r={11} fill="none" stroke={light} strokeWidth="1" />
                  <circle cx={cx + 11} cy={38} r={11} fill="none" stroke={light} strokeWidth="1" />
                  <circle cx={cx} cy={38} r={2.4} fill={primary} />
                </g>
              ))}
            </>
          ) : theme.motif === 'nyepi' ? (
            <>
              <circle cx={38} cy={18} r={2} fill="#F8FAFC" className="holiday-twinkle-slow" />
              <circle cx={78} cy={12} r={1.6} fill={light} className="holiday-twinkle" />
              <circle cx={158} cy={16} r={2.2} fill="#F8FAFC" className="holiday-twinkle-fast" />
              <circle cx={182} cy={34} r={1.5} fill={light} className="holiday-twinkle-slow" />
              <path d="M90 70 L90 54 L100 46 L94 46 L108 36 L102 36 L112 24 L122 36 L116 36 L130 46 L124 46 L134 54 L134 70 Z" fill="#0F172A" opacity="0.5" stroke={primary} strokeWidth="0.9" />
            </>
          ) : theme.motif === 'natal' ? (
            <>
              <path d="M92 68 L108 34 L124 68 Z M96 48 L108 24 L120 48 Z" fill="#166534" stroke={light} strokeWidth="0.9" opacity="0.88" />
              <Sparkle cx={108} cy={18} size={6.5} fill="#FACC15" className="holiday-twinkle" />
              <Sparkle cx={48} cy={28} size={5} fill="#FFFFFF" className="holiday-drift" />
              <Sparkle cx={162} cy={24} size={4.5} fill="#FFFFFF" className="holiday-drift" />
            </>
          ) : theme.motif === 'darmasamudra' ? (
            <>
              <path d="M10 52 Q36 38 62 52 T114 52 T166 52 T205 52" fill="none" stroke={light} strokeWidth="1.8" opacity="0.7" />
              <path d="M10 62 Q40 50 70 62 T130 62 T190 62" fill="none" stroke={primary} strokeWidth="1.4" opacity="0.55" />
              <path d="M84 44 L92 32 L126 32 L132 44 Z" fill={light} opacity="0.7" className="holiday-float" />
            </>
          ) : theme.motif === 'dokter' || theme.motif === 'bidan' || theme.motif === 'pmi' ? (
            <>
              <path d="M12 42 L62 42 L74 42 L84 18 L96 60 L108 30 L118 42 L198 42" fill="none" stroke={light} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
              <circle cx={158} cy={22} r={2.8} fill={primary} className="holiday-twinkle" />
            </>
          ) : theme.motif === 'valentine' ? (
            <>
              <path transform="translate(64,20) scale(0.7)" d="M0 12 C0 -4 -22 -4 -22 12 C-22 26 0 38 0 42 C0 38 22 26 22 12 C22 -4 0 -4 0 12 Z" fill="#FB7185" opacity="0.78" className="holiday-float" />
              <path transform="translate(148,14) scale(0.5)" d="M0 12 C0 -4 -22 -4 -22 12 C-22 26 0 38 0 42 C0 38 22 26 22 12 C22 -4 0 -4 0 12 Z" fill={light} opacity="0.7" className="holiday-float" />
            </>
          ) : theme.motif === 'pasarmodal' ? (
            <>
              <polyline points="20,60 54,48 84,54 118,32 150,38 188,16" fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={188} cy={16} r={3.5} fill="#FACC15" className="holiday-twinkle" />
            </>
          ) : theme.motif === 'guru' || theme.motif === 'buku' ? (
            <>
              <rect x={64} y={48} width={82} height={11} rx={2.5} fill={primary} opacity="0.8" />
              <rect x={76} y={35} width={72} height={11} rx={2.5} fill={light} opacity="0.85" />
              <rect x={70} y={22} width={76} height={11} rx={2.5} fill={secondary} opacity="0.8" />
            </>
          ) : (
            <>
              <FireworkBurst cx={48} cy={26} r={19} color={primary} coreColor={light} />
              <FireworkBurst cx={158} cy={24} r={17} color={secondary} coreColor={light} className="holiday-burst-delay" />
              <text
                x="104"
                y="56"
                textAnchor="middle"
                fill={light}
                fontSize="28"
                fontWeight="900"
                letterSpacing="-1"
                opacity="0.22"
                fontFamily="Cinzel, serif"
              >
                {theme.yearLabel}
              </text>
            </>
          )}
          <Sparkle cx={84} cy={14} size={5.5} fill={light} className="holiday-twinkle" />
          <Sparkle cx={192} cy={52} size={5.5} fill={tertiary} className="holiday-twinkle-fast" />
        </svg>
      );

    case 'daily':
    case 'utang':
    case 'corporate':
    case 'cod':
    case 'sub_agen':
    case 'khusus':
    case 'monthly':
    case 'annual':
    default:
      return (
        <svg viewBox="0 0 185 72" className="w-[130px] lg:w-[175px] h-[66px] shrink-0" aria-hidden="true">
          {isLanternTheme ? (
            <>
              <HangingLantern x={48} height={12} bodyColor={primary} trimColor={light} />
              <HangingLantern x={128} height={18} bodyColor={secondary} trimColor={primary} />
            </>
          ) : (
            <>
              <FireworkBurst cx={52} cy={30} r={16} color={primary} coreColor={light} />
              <FireworkBurst cx={136} cy={24} r={14} color={secondary} coreColor={light} className="holiday-burst-delay" />
            </>
          )}
          <path d="M12 56 Q92 22 174 48" fill="none" stroke={primary} strokeWidth="1.4" strokeDasharray="4 5" opacity="0.55" />
          <Sparkle cx={94} cy={16} size={5.5} fill={light} className="holiday-twinkle" />
          <Sparkle cx={166} cy={54} size={4.5} fill={tertiary} className="holiday-twinkle-slow" />
        </svg>
      );
  }
}

export function HolidayBannerStrip({
  theme,
  route = 'dashboard',
  weatherOverlay = 'transparent',
}: {
  theme: HolidayTheme | null;
  route?: HolidayRouteKey;
  weatherOverlay?: string;
}) {
  const [riddleOpen, setRiddleOpen] = useState(false);
  const [answerShown, setAnswerShown] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [quoteExiting, setQuoteExiting] = useState(false);

  const quotePool = useMemo(() => {
    if (!theme) return [];
    return buildRouteQuotePool(theme, route);
  }, [theme, route]);

  const themeKey = theme ? `${theme.motif}:${theme.title}:${route}` : '';

  useEffect(() => {
    setQuoteIdx(0);
    setQuoteExiting(false);
    if (quotePool.length <= 1) return;

    let swapTimer: number | undefined;
    const interval = window.setInterval(() => {
      setQuoteExiting(true);
      swapTimer = window.setTimeout(() => {
        setQuoteIdx((prev) => (prev + 1) % quotePool.length);
        setQuoteExiting(false);
      }, 280);
    }, 10_000);

    return () => {
      window.clearInterval(interval);
      if (swapTimer !== undefined) {
        window.clearTimeout(swapTimer);
      }
    };
  }, [themeKey, quotePool.length]);

  const QUOTE_ENTER_CLASSES = [
    'tiki-quote-in-glide',
    'tiki-quote-in-flip',
    'tiki-quote-in-rise',
    'tiki-quote-in-unveil',
  ];
  const quoteAnimClass = quoteExiting
    ? 'tiki-quote-out'
    : QUOTE_ENTER_CLASSES[quoteIdx % QUOTE_ENTER_CLASSES.length];

  if (!theme) return null;
  const copy = theme.routeCopy[route] || theme.routeCopy.dashboard;
  const activeSubtitle = quotePool[quoteIdx] || copy.subtitle;
  const riddle = theme.riddle;
  const isHoliday = theme.isHoliday !== false;
  const titleFontClass = getHolidayTitleFontClass(theme);
  const placement = getMenuMascotPlacement(route);

  return (
    <div
      className={`${copy.bgClass} ${copy.borderClass} ${
        isHoliday ? 'tiki-gradient-flow shadow-md' : 'shadow-sm'
      } border rounded-2xl px-4 sm:px-5 pt-3 pb-3.5 mb-4 overflow-hidden relative no-print`}
      role="status"
      aria-label={copy.title}
    >
      {/* Subtle live weather tint harmonized with the holiday banner */}
      {weatherOverlay && weatherOverlay !== 'transparent' && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: weatherOverlay }}
          aria-hidden="true"
        />
      )}

      {/* Commercial glossy light sheen — more prominent during major holidays */}
      <div
        className={`tiki-ad-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 ${
          isHoliday ? 'opacity-30' : 'opacity-12'
        }`}
        style={{
          background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.65) 50%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      {/* Ambient glow orbs */}
      <div
        className={`pointer-events-none absolute -top-10 right-24 w-44 h-44 rounded-full blur-2xl ${
          isHoliday ? 'tiki-aurora-drift opacity-24' : 'opacity-14'
        }`}
        style={{ background: theme.palette.primary }}
        aria-hidden="true"
      />
      {isHoliday && (
        <div
          className="tiki-aurora-drift-delay pointer-events-none absolute -bottom-12 left-10 w-36 h-36 rounded-full opacity-18 blur-2xl"
          style={{ background: theme.palette.secondary }}
          aria-hidden="true"
        />
      )}

      {/* Animated accent progress track along bottom edge */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-white/12 overflow-hidden" aria-hidden="true">
        <div
          className="tiki-ad-drive-fast h-full w-24 rounded-full"
          style={{ background: `linear-gradient(90deg, transparent, ${theme.palette.primary}, ${theme.palette.light})` }}
        />
      </div>

      <div className="relative z-10 flex items-center justify-between gap-3">
        {/* Left-placed 3D Mas TIKI on select menus (utang, sub_agen, khusus) for balanced variety */}
        {placement.side === 'left' && (
          <div className="shrink-0 flex items-center justify-center pr-1">
            <TikiMascotSvg
              route={route}
              theme={theme}
              slot="banner"
              size="lg"
              className={`hidden sm:block ${placement.animClass}`}
            />
            <TikiMascotSvg
              route={route}
              theme={theme}
              slot="banner"
              size="sm"
              className={`sm:hidden ${placement.animClass}`}
            />
          </div>
        )}

        {/* Copy block */}
        <div className="min-w-0 space-y-1 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded ${theme.badgeClass}`}
            >
              {copy.tag}
            </span>
            <h3
              className={`text-sm sm:text-base lg:text-[17px] font-extrabold tracking-tight ${titleFontClass} ${theme.titleClass}`}
            >
              {copy.title}
            </h3>
            {riddle && (
              <button
                type="button"
                onClick={() => {
                  setRiddleOpen((prev) => !prev);
                  if (riddleOpen) setAnswerShown(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors cursor-pointer whitespace-nowrap"
                aria-expanded={riddleOpen}
              >
                <HelpCircle className="w-3 h-3" />
                <span>{riddleOpen ? 'Tutup Tebakan' : 'Tebak-tebakan'}</span>
              </button>
            )}
          </div>
          <div className="min-h-[1.25rem] overflow-hidden">
            <p
              key={`${themeKey}:${quoteIdx}`}
              className={`text-[11px] sm:text-xs leading-snug max-w-2xl ${quoteAnimClass} ${theme.subtitleClass}`}
            >
              {activeSubtitle}
            </p>
          </div>
        </div>

        {/* Right visual block: scenic ornament + right-placed 3D Mas TIKI */}
        <div className="shrink-0 flex items-center gap-1.5">
          <div className="hidden lg:flex items-center">
            <RouteScenicAccent theme={theme} route={route} />
          </div>
          {placement.side === 'right' && (
            <>
              <TikiMascotSvg
                route={route}
                theme={theme}
                slot="banner"
                size="lg"
                className={`hidden sm:block ${placement.animClass}`}
              />
              <TikiMascotSvg
                route={route}
                theme={theme}
                slot="banner"
                size="sm"
                className={`sm:hidden ${placement.animClass}`}
              />
            </>
          )}
        </div>
      </div>

      {/* Interactive Courier Riddle Panel with cute thinking 3D Mas TIKI */}
      {riddle && riddleOpen && (
        <div className="tiki-riddle-reveal relative z-10 mt-2.5 pt-2.5 border-t border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TikiMascotSvg route={route} theme={theme} slot="riddle" size="sm" className="hidden sm:block" />
            <div className="text-[11.5px] sm:text-xs text-white/95 space-y-1 max-w-3xl">
              <p className="font-semibold">
                <span className="text-amber-200 mr-1.5">Tebak Kurir:</span>
                {riddle.question}
              </p>
              {riddle.hint && !answerShown && (
                <p className="text-[11px] text-white/75 italic">Petunjuk: {riddle.hint}</p>
              )}
              {answerShown && (
                <p className="text-[11.5px] text-emerald-200 font-semibold">
                  Jawaban: {riddle.answer}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAnswerShown((prev) => !prev)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/30 text-[11px] font-bold text-white transition-colors cursor-pointer shrink-0 self-start sm:self-center"
          >
            {answerShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{answerShown ? 'Sembunyikan' : 'Lihat Jawaban'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function HolidaySidebarBackdrop({ theme }: { theme: HolidayTheme | null }) {
  if (!theme) return null;
  const { primary, secondary, tertiary, light } = theme.palette;
  const isHoliday = theme.isHoliday !== false;
  const isIslamic =
    theme.motif === 'lebaran' ||
    theme.motif === 'ramadhan' ||
    theme.motif === 'iduladha' ||
    theme.motif === 'islami' ||
    theme.motif === 'maulid' ||
    theme.motif === 'isramikraj';

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute -top-12 -right-10 w-44 h-44 rounded-full opacity-18 blur-3xl"
        style={{ background: primary }}
      />
      <div
        className="absolute bottom-16 -left-12 w-40 h-40 rounded-full opacity-14 blur-3xl"
        style={{ background: secondary }}
      />

      {/* Rich top-right fireworks/lanterns ONLY during major holidays, positioned clear of the TIKI logo */}
      {isHoliday && (
        <svg viewBox="0 0 120 120" className="absolute top-12 -right-3 w-24 h-24 opacity-55">
          {isIslamic ? (
            <>
              <HangingLantern x={78} height={14} bodyColor={primary} trimColor={light} />
              <HangingLantern x={102} height={6} bodyColor={secondary} trimColor={primary} />
            </>
          ) : theme.motif === 'imlek' ? (
            <HangingLantern x={88} height={10} bodyColor="#EF4444" trimColor={primary} />
          ) : theme.motif === 'hutri' ? (
            <>
              <path d="M20 4 Q70 28 120 6" fill="none" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.7" />
              <polygon points="48,14 68,17 56,34" fill="#FFFFFF" opacity="0.9" />
              <polygon points="78,17 98,14 88,33" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.9" />
            </>
          ) : (
            <>
              <FireworkBurst cx={80} cy={40} r={20} color={primary} coreColor={light} />
              <Sparkle cx={44} cy={24} size={4.5} fill={light} className="holiday-twinkle" />
              <Sparkle cx={102} cy={72} size={5} fill={secondary} className="holiday-twinkle-fast" />
            </>
          )}
        </svg>
      )}

      {/* Subtle ambient line on normal months, fuller sparkles on holidays */}
      <svg viewBox="0 0 248 90" className={`absolute bottom-24 left-0 w-full h-24 ${isHoliday ? 'opacity-45' : 'opacity-22'}`}>
        {isHoliday && (
          <>
            <Sparkle cx={28} cy={42} size={5} fill={primary} className="holiday-twinkle-slow" />
            <Sparkle cx={216} cy={28} size={6} fill={light} className="holiday-twinkle" />
            <Sparkle cx={162} cy={66} size={4.5} fill={secondary} className="holiday-twinkle-fast" />
            <circle cx={68} cy={70} r={2.2} fill={tertiary} className="holiday-drift" />
          </>
        )}
        <path d="M12 78 Q124 52 236 78" fill="none" stroke={primary} strokeWidth="1" opacity="0.4" strokeDasharray="4 4" />
      </svg>
    </div>
  );
}

export function HolidaySidebarBadge({ theme }: { theme: HolidayTheme | null }) {
  if (!theme) return null;
  const titleFontClass = getHolidayTitleFontClass(theme);
  return (
    <div
      className={`mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wide shadow-xs ${
        theme.isHoliday !== false ? 'tiki-pop-pulse' : ''
      } ${theme.badgeClass}`}
    >
      <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" aria-hidden="true">
        <Sparkle cx={8} cy={8} size={6.5} fill={theme.palette.primary} className="holiday-twinkle" />
      </svg>
      <span className={titleFontClass}>{theme.sidebarChip}</span>
    </div>
  );
}

export function HolidayLoginHeroOverlay({ theme }: { theme: HolidayTheme | null }) {
  if (!theme) return null;
  const isHoliday = theme.isHoliday !== false;

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden="true">
      {/* Subtle diagonal commercial light sheen across the 15-second animated backdrop */}
      <div
        className={`tiki-ad-sheen absolute inset-y-0 left-0 w-1/3 ${isHoliday ? 'opacity-18' : 'opacity-10'}`}
        style={{
          background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)',
        }}
      />
    </div>
  );
}

export function HolidayLoginBadge({
  theme,
  mode = 'login',
}: {
  theme: HolidayTheme | null;
  mode?: 'login' | 'register';
}) {
  if (!theme) return null;

  const titleFontClass = getHolidayTitleFontClass(theme);
  const headline =
    mode === 'register' ? `Daftar Akun · ${theme.badgeText}` : theme.title;
  const sub =
    mode === 'register'
      ? `Selamat bergabung pada ${theme.badgeText} bersama tim TIKI PLW.`
      : theme.subtitle;

  return (
    <div
      className={`${theme.bannerBgClass} ${theme.bannerBorderClass} ${
        theme.isHoliday !== false ? 'tiki-gradient-flow' : ''
      } border rounded-xl px-4 py-2.5 mb-5 flex items-center justify-between gap-3 overflow-hidden relative shadow-xs`}
    >
      <div className="relative z-10 min-w-0">
        <p className={`text-[10px] font-extrabold uppercase tracking-wider ${theme.titleClass}`}>
          {theme.badgeText}
        </p>
        <p className={`text-xs sm:text-[13.5px] font-extrabold text-white ${titleFontClass}`}>
          <MarqueeText>{headline}</MarqueeText>
        </p>
        <p className={`text-[10.5px] leading-snug ${theme.subtitleClass}`}>
          <MarqueeText>{sub}</MarqueeText>
        </p>
      </div>
      <div className="relative z-10 shrink-0">
        <TikiMascotSvg route="dashboard" theme={theme} slot="login" size="md" className="tiki-mascot-bob" />
      </div>
    </div>
  );
}

export type { HolidayMotif };

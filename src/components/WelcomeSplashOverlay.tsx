import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DEFAULT_BRANCH } from '../types/finance';
import type { HolidayTheme } from '../lib/holidayTheme';
import { selectNextWelcomeAnimation } from '../lib/welcomeAnimations';

interface WelcomeSplashOverlayProps {
  theme: HolidayTheme;
  onComplete: () => void;
}

type WelcomeAct = 'logo' | 'corp' | 'title';

const ACT_CORP_MS = 1_850;
const ACT_TITLE_MS = 3_550;
const FADE_OUT_MS = 5_200;
const TOTAL_DURATION_MS = 6_250;

const EMBER_SEEDS = [
  { left: 10, size: 3, dur: 8.2, delay: 0.2 },
  { left: 22, size: 2.5, dur: 9.4, delay: 1.1 },
  { left: 36, size: 3, dur: 8.8, delay: 0.6 },
  { left: 50, size: 2.5, dur: 9.6, delay: 1.8 },
  { left: 64, size: 3, dur: 8.4, delay: 0.4 },
  { left: 78, size: 2.5, dur: 9.2, delay: 1.5 },
  { left: 90, size: 3, dur: 8.6, delay: 0.9 },
];

/**
 * Refined, well-proportioned welcome opening for Finance TIKI PLW:
 * - Act 1 (0.0s–1.85s): Official TIKI logo with subtle masked light sheen
 * - Act 2 (1.85s–3.55s): PT. TIKI IRHANA BERKAH & Agen Utama Kota Palu + 3D Mas TIKI mascot
 * - Act 3 (3.55s–5.2s): Shimmering "Finance TIKI PLW" title in active holiday/monthly font
 * - Smooth dissolve transition (5.2s–6.25s) directly into the live app.
 */
export function WelcomeSplashOverlay({ theme, onComplete }: WelcomeSplashOverlayProps) {
  const [act, setAct] = useState<WelcomeAct>('logo');
  const [leaving, setLeaving] = useState(false);

  const selection = useMemo(() => selectNextWelcomeAnimation(theme, new Date()), [theme]);

  useEffect(() => {
    const tCorp = window.setTimeout(() => setAct('corp'), ACT_CORP_MS);
    const tTitle = window.setTimeout(() => setAct('title'), ACT_TITLE_MS);
    const tLeave = window.setTimeout(() => setLeaving(true), FADE_OUT_MS);
    const tDone = window.setTimeout(() => onComplete(), TOTAL_DURATION_MS);

    return () => {
      window.clearTimeout(tCorp);
      window.clearTimeout(tTitle);
      window.clearTimeout(tLeave);
      window.clearTimeout(tDone);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onComplete, 650);
  };

  const { stock, palette, headlineFontClass, periodLabel, mascotSrc } = selection;

  const metalTextGradient = `linear-gradient(108deg, ${palette.metalPrimary} 0%, ${palette.metalBright} 38%, #FFFFFF 50%, ${palette.metalBright} 62%, ${palette.metalPrimary} 100%)`;

  const mascotOnLeft = stock.mascotPlacement === 'left';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pembukaan Finance TIKI PLW"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden text-white select-none transition-all duration-[1000ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        leaving
          ? 'opacity-0 scale-[1.03] blur-[6px] pointer-events-none'
          : 'opacity-100 scale-100 blur-0'
      }`}
      style={{ background: palette.bgCss }}
    >
      {/* Subtle, Intentional Background Layer */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Soft vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, transparent 38%, rgba(0, 0, 0, 0.45) 100%)',
          }}
        />

        {/* Gentle corner spotlight wash (subtle, never flashy) */}
        {(stock.stageStyle === 'spotlights' ||
          stock.stageStyle === 'sunburst' ||
          stock.stageStyle === 'horizon_flare') && (
          <>
            <div
              className="absolute -top-24 -left-16 h-[110vh] w-[30vw] tiki-gala-beam-left opacity-30"
              style={{
                background: `linear-gradient(180deg, ${palette.beamColor} 0%, transparent 72%)`,
                clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                filter: 'blur(32px)',
              }}
            />
            <div
              className="absolute -top-24 -right-16 h-[110vh] w-[30vw] tiki-gala-beam-right opacity-25"
              style={{
                background: `linear-gradient(180deg, ${palette.secondaryAccent}22 0%, transparent 72%)`,
                clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                filter: 'blur(32px)',
              }}
            />
          </>
        )}

        {/* Delicate ribbon sweep for ribbon/speed stocks */}
        {(stock.stageStyle === 'gold_curtain' || stock.stageStyle === 'speed_ribbons') && (
          <div
            className="absolute inset-y-0 left-0 w-[26vw] tiki-gala-ribbon-sweep opacity-40"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${palette.metalPrimary}22 50%, transparent 100%)`,
              filter: 'blur(22px)',
            }}
          />
        )}

        {/* Subtle concentric rings for radar/prism stocks */}
        {(stock.stageStyle === 'radar_hub' || stock.stageStyle === 'prism_rings') && (
          <>
            <div
              className="absolute top-1/2 left-1/2 h-[26rem] w-[26rem] rounded-full border tiki-gala-ring-pulse"
              style={{ borderColor: `${palette.metalPrimary}30` }}
            />
            <div
              className="absolute top-1/2 left-1/2 h-[38rem] w-[38rem] rounded-full border tiki-gala-ring-slow"
              style={{ borderColor: `${palette.secondaryAccent}20` }}
            />
          </>
        )}

        {/* Clean single TIKI express route curve */}
        <svg
          viewBox="0 0 1440 720"
          className="absolute inset-0 h-full w-full opacity-35"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="tikiIntroArc" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={palette.metalPrimary} stopOpacity="0" />
              <stop offset="50%" stopColor={palette.metalBright} stopOpacity="0.85" />
              <stop offset="100%" stopColor={palette.secondaryAccent} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M -40 540 Q 380 210 740 360 T 1480 210"
            fill="none"
            stroke="url(#tikiIntroArc)"
            strokeWidth="1.5"
            strokeDasharray="8 12"
            className="tiki-gala-route-flow"
          />
        </svg>

        {/* Quiet drifting dust accents */}
        {EMBER_SEEDS.map((e, i) => (
          <span
            key={i}
            className="absolute -bottom-5 rounded-full tiki-gala-ember"
            style={{
              left: `${e.left}%`,
              width: `${e.size}px`,
              height: `${e.size}px`,
              animationDuration: `${e.dur}s`,
              animationDelay: `${e.delay}s`,
              backgroundColor: i % 2 === 0 ? palette.metalBright : palette.secondaryAccent,
              boxShadow: `0 0 ${e.size * 2.5}px ${palette.metalPrimary}99`,
              opacity: 0.65,
            }}
          />
        ))}
      </div>

      {/* Subtle Skip Button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute top-5 right-6 z-30 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.14] px-3 py-1 text-[11px] font-medium tracking-wide text-white/75 hover:text-white backdrop-blur-md transition-colors cursor-pointer"
      >
        <span>Lewati</span>
        <ArrowRight className="w-3 h-3" />
      </button>

      {/* Quiet Corner Brand Mark after Act 1 */}
      {act !== 'logo' && (
        <div className="absolute top-5 left-6 z-20 flex items-center gap-2.5 opacity-80 transition-opacity duration-700">
          <img
            src="/assets/tiki-logo-white.png"
            alt="Logo TIKI"
            draggable={false}
            className="h-4 sm:h-5 w-auto object-contain select-none pointer-events-none"
          />
          <span
            className="hidden sm:inline-block h-3 w-px"
            style={{ backgroundColor: `${palette.metalPrimary}55` }}
          />
          <span className="hidden sm:inline-block text-[10px] font-medium uppercase tracking-[0.18em] text-white/65">
            {DEFAULT_BRANCH}
          </span>
        </div>
      )}

      {/* Well-proportioned 3D Mas TIKI Mascot (normal size, smooth entrance) */}
      {act !== 'logo' && (
        <div
          className={`pointer-events-none fixed inset-x-0 bottom-0 z-10 flex items-end px-6 sm:px-10 ${
            mascotOnLeft ? 'justify-start' : 'justify-end'
          }`}
          aria-hidden="true"
        >
          <div className={mascotOnLeft ? 'tiki-gala-mascot-left' : 'tiki-gala-mascot-right'}>
            <div
              className="absolute inset-x-4 bottom-6 h-16 rounded-full blur-2xl opacity-40"
              style={{ backgroundColor: palette.metalPrimary }}
            />
            <img
              src={mascotSrc}
              alt="Maskot 3D Mas TIKI"
              draggable={false}
              className="relative h-28 sm:h-36 md:h-40 w-auto object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)] tiki-gala-mascot-float opacity-95"
            />
          </div>
        </div>
      )}

      {/* Center Stage (Normal, Balanced Sizes) */}
      <div className="relative z-20 flex flex-col items-center justify-center text-center px-6 max-w-3xl mx-auto">
        {/* ACT 1: Normal Official TIKI Logo with Masked Specular Light Sheen */}
        {act === 'logo' && (
          <div key="act-logo" className="relative flex flex-col items-center justify-center">
            <div
              className="pointer-events-none absolute h-32 w-64 sm:h-40 sm:w-80 rounded-full blur-3xl opacity-55 tiki-gala-flare"
              style={{
                background: `radial-gradient(ellipse at center, ${palette.flareColor} 0%, ${palette.metalPrimary}22 45%, transparent 75%)`,
              }}
            />

            <div className={`relative ${stock.logoAnimClass}`}>
              <img
                src="/assets/tiki-logo-white.png"
                alt="Logo TIKI"
                draggable={false}
                className="h-11 sm:h-14 md:h-16 w-auto object-contain select-none pointer-events-none drop-shadow-[0_6px_22px_rgba(255,255,255,0.28)]"
              />
              {/* Specular light glint masked strictly to the logo shape */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{
                  maskImage: "url('/assets/tiki-logo-white.png')",
                  WebkitMaskImage: "url('/assets/tiki-logo-white.png')",
                  maskSize: 'contain',
                  WebkitMaskSize: 'contain',
                  maskRepeat: 'no-repeat',
                  WebkitMaskRepeat: 'no-repeat',
                  maskPosition: 'center',
                  WebkitMaskPosition: 'center',
                }}
              >
                <div
                  className="absolute inset-y-0 left-0 w-1/2 tiki-gala-logo-sheen"
                  style={{
                    background: `linear-gradient(105deg, transparent 0%, ${palette.metalBright}E6 48%, #FFFFFF 52%, ${palette.metalPrimary}B3 60%, transparent 100%)`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ACT 2: Corporate Name (normal, crisp sizing) */}
        {act === 'corp' && (
          <div key="act-corp" className="relative flex flex-col items-center space-y-3">
            <div
              className="h-px w-24 sm:w-36 tiki-gala-rule-expand"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${palette.metalBright} 50%, transparent 100%)`,
              }}
            />
            <p
              className={`text-base sm:text-xl md:text-2xl font-bold uppercase tracking-[0.2em] leading-snug tiki-gala-metal-shimmer ${stock.corpAnimClass}`}
              style={{ backgroundImage: metalTextGradient }}
            >
              PT. TIKI IRHANA BERKAH
            </p>
            <div
              className="h-px w-32 sm:w-48 tiki-gala-rule-expand"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${palette.metalPrimary} 50%, transparent 100%)`,
              }}
            />
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.28em] text-white/75 pt-0.5">
              {DEFAULT_BRANCH}
            </p>
          </div>
        )}

        {/* ACT 3: Welcome Title — Finance TIKI PLW (normal, refined scale) */}
        {act === 'title' && (
          <div key="act-title" className="relative flex flex-col items-center space-y-2.5">
            <div
              className="pointer-events-none absolute -inset-x-12 -inset-y-8 rounded-full blur-3xl opacity-35 tiki-gala-flare"
              style={{
                background: `radial-gradient(ellipse at center, ${palette.metalPrimary}44 0%, transparent 72%)`,
              }}
            />
            <p
              className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.3em] opacity-90"
              style={{ color: palette.metalBright }}
            >
              Selamat Datang di
            </p>
            <h1
              className={`relative text-2xl sm:text-4xl md:text-[2.75rem] font-extrabold uppercase tracking-[0.04em] leading-tight drop-shadow-[0_6px_18px_rgba(0,0,0,0.35)] tiki-gala-metal-shimmer ${headlineFontClass} ${stock.titleAnimClass}`}
              style={{ backgroundImage: metalTextGradient }}
            >
              Finance TIKI PLW
            </h1>
            <div
              className="h-px w-32 sm:w-48 mt-0.5 tiki-gala-rule-expand"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${palette.metalBright} 50%, transparent 100%)`,
              }}
            />
            <p className="text-[10.5px] sm:text-[11px] font-medium uppercase tracking-[0.24em] text-white/70 pt-0.5">
              {periodLabel}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

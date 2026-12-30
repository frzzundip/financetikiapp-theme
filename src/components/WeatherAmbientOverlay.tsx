import type { WeatherAtmosphere } from '../lib/weather';

const RAIN_DROPS = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: `${(i * 3.7 + (i % 4) * 1.1) % 100}%`,
  height: `${18 + (i % 4) * 8}px`,
  duration: `${0.72 + (i % 5) * 0.14}s`,
  delay: `${-((i * 0.37) % 1.4)}s`,
  opacity: 0.25 + (i % 3) * 0.12,
}));

const CLOUDS = [
  { top: '6%', width: 220, height: 64, duration: '44s', delay: '-4s', opacity: 0.26 },
  { top: '16%', width: 280, height: 78, duration: '58s', delay: '-22s', opacity: 0.2 },
  { top: '28%', width: 190, height: 56, duration: '48s', delay: '-14s', opacity: 0.16 },
  { top: '42%', width: 250, height: 68, duration: '66s', delay: '-36s', opacity: 0.12 },
];

const SNOW_FLAKES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${(i * 4.8 + (i % 3) * 1.7) % 100}%`,
  size: 4 + (i % 3) * 2,
  duration: `${6 + (i % 5) * 1.4}s`,
  delay: `${-((i * 0.9) % 7)}s`,
}));

const NIGHT_STARS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.9 + 3) % 94}%`,
  top: `${4 + ((i * 17) % 44)}%`,
  size: i % 3 === 0 ? 3 : 2,
  delay: `${(i * 0.45).toFixed(2)}s`,
}));

function SoftCloudSvg({ width, height, fill }: { width: number; height: number; fill: string }) {
  return (
    <svg width={width} height={height} viewBox="0 0 240 76" fill="none" aria-hidden="true">
      <path
        d="M52 68H198C216.778 68 232 54.12 232 37C232 21.41 219.35 8.51 202.93 6.33C196.42 -2.11 180.5 2 174 12C167.2 4.2 153.5 1.5 141 6.5C131 1.2 117 2.2 108 11.2C96 5.5 80 8.5 72 19C59 17.5 46 25 43 37C25 38 12 49 12 60C12 64.5 17 68 52 68Z"
        fill={fill}
      />
    </svg>
  );
}

/**
 * Full-viewport non-blocking weather atmosphere layer.
 * Blends naturally with the active holiday/monthly theme so rain, overcast clouds,
 * blazing hot sun, night stars, or snow visibly adapt the entire interface.
 */
export function WeatherAmbientOverlay({
  atmosphere,
  hasWeather,
  subtle = false,
}: {
  atmosphere: WeatherAtmosphere;
  hasWeather: boolean;
  subtle?: boolean;
}) {
  if (!hasWeather) return null;

  const isRainy = atmosphere === 'rain' || atmosphere === 'storm';
  const isStorm = atmosphere === 'storm';
  const isCloudy = atmosphere === 'cloudy' || isRainy;
  const isHot = atmosphere === 'hot';
  const isSunny = atmosphere === 'sunny';
  const isNight = atmosphere === 'clear_night';
  const isSnow = atmosphere === 'snow';

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden no-print"
      aria-hidden="true"
    >
      {/* Atmospheric sky wash */}
      {isRainy && (
        <div
          className={`absolute inset-0 ${subtle ? 'opacity-45' : 'opacity-80'}`}
          style={{
            background: isStorm
              ? 'linear-gradient(180deg, rgba(15,23,42,0.22) 0%, rgba(51,65,85,0.12) 48%, rgba(30,41,59,0.08) 100%)'
              : 'linear-gradient(180deg, rgba(51,65,85,0.16) 0%, rgba(71,85,105,0.08) 45%, rgba(148,163,184,0.05) 100%)',
          }}
        />
      )}

      {atmosphere === 'cloudy' && (
        <div
          className={`absolute inset-0 ${subtle ? 'opacity-40' : 'opacity-75'}`}
          style={{
            background:
              'linear-gradient(180deg, rgba(100,116,139,0.15) 0%, rgba(148,163,184,0.08) 52%, transparent 100%)',
          }}
        />
      )}

      {(isHot || isSunny) && (
        <div
          className={`absolute inset-0 ${subtle ? 'opacity-50' : 'opacity-90'}`}
          style={{
            background: isHot
              ? 'radial-gradient(ellipse 68% 50% at 92% 6%, rgba(251,191,36,0.28) 0%, rgba(245,158,11,0.12) 42%, transparent 72%)'
              : 'radial-gradient(ellipse 62% 45% at 90% 8%, rgba(253,224,71,0.18) 0%, rgba(251,191,36,0.06) 44%, transparent 70%)',
          }}
        />
      )}

      {isNight && (
        <div
          className={`absolute inset-0 ${subtle ? 'opacity-45' : 'opacity-80'}`}
          style={{
            background:
              'linear-gradient(180deg, rgba(15,23,42,0.16) 0%, rgba(49,46,129,0.07) 48%, transparent 100%)',
          }}
        />
      )}

      {/* Drifting overcast / rain clouds */}
      {isCloudy && (
        <div className="absolute inset-0 overflow-hidden">
          {CLOUDS.map((cloud, idx) => (
            <div
              key={idx}
              className="tiki-weather-cloud absolute left-0"
              style={{
                top: cloud.top,
                animationDuration: cloud.duration,
                animationDelay: cloud.delay,
                opacity: subtle ? cloud.opacity * 0.65 : isRainy ? cloud.opacity * 1.15 : cloud.opacity,
              }}
            >
              <SoftCloudSvg
                width={cloud.width}
                height={cloud.height}
                fill={isStorm ? '#334155' : isRainy ? '#475569' : '#64748B'}
              />
            </div>
          ))}
        </div>
      )}

      {/* Falling raindrops */}
      {isRainy && (
        <div className="absolute inset-0 overflow-hidden">
          {RAIN_DROPS.slice(0, isStorm ? 28 : 22).map((drop) => (
            <span
              key={drop.id}
              className="tiki-weather-raindrop absolute top-0 rounded-full"
              style={{
                left: drop.left,
                width: isStorm ? '2px' : '1.5px',
                height: drop.height,
                background:
                  'linear-gradient(180deg, rgba(56,189,248,0) 0%, rgba(56,189,248,0.65) 55%, rgba(30,64,175,0.75) 100%)',
                opacity: subtle ? drop.opacity * 0.6 : drop.opacity,
                animationDuration: isStorm ? `${parseFloat(drop.duration) * 0.78}s` : drop.duration,
                animationDelay: drop.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle distant lightning shimmer for thunderstorm */}
      {isStorm && !subtle && (
        <div className="tiki-weather-lightning absolute inset-0 bg-sky-100" />
      )}

      {/* Radiant blazing sun orb + soft rotating rays for Hot / Sunny */}
      {(isHot || isSunny) && (
        <div
          className={`absolute -top-24 -right-24 ${isHot ? 'w-[340px] h-[340px]' : 'w-[280px] h-[280px]'} flex items-center justify-center`}
        >
          <div
            className="tiki-weather-sun-rays absolute inset-0 rounded-full"
            style={{
              background: isHot
                ? 'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.18) 0deg 10deg, transparent 10deg 30deg)'
                : 'repeating-conic-gradient(from 0deg, rgba(253,224,71,0.11) 0deg 9deg, transparent 9deg 30deg)',
              maskImage: 'radial-gradient(circle, black 20%, transparent 72%)',
              WebkitMaskImage: 'radial-gradient(circle, black 20%, transparent 72%)',
            }}
          />
          <div
            className="tiki-weather-sun-core rounded-full blur-2xl"
            style={{
              width: isHot ? '180px' : '140px',
              height: isHot ? '180px' : '140px',
              background: isHot
                ? 'radial-gradient(circle, rgba(254,240,138,0.85) 0%, rgba(251,191,36,0.45) 50%, transparent 75%)'
                : 'radial-gradient(circle, rgba(254,249,195,0.65) 0%, rgba(253,224,71,0.28) 52%, transparent 75%)',
            }}
          />
        </div>
      )}

      {/* Gentle snowflakes */}
      {isSnow && (
        <div className="absolute inset-0 overflow-hidden">
          {SNOW_FLAKES.map((flake) => (
            <span
              key={flake.id}
              className="tiki-weather-snowflake absolute top-0 rounded-full bg-white shadow-sm"
              style={{
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle twinkling stars at clear night */}
      {isNight && (
        <div className="absolute inset-0 overflow-hidden">
          {NIGHT_STARS.map((star) => (
            <span
              key={star.id}
              className="holiday-twinkle-slow absolute rounded-full bg-indigo-200"
              style={{
                left: star.left,
                top: star.top,
                width: `${star.size}px`,
                height: `${star.size}px`,
                animationDelay: star.delay,
                opacity: subtle ? 0.35 : 0.65,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

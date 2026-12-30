import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  Droplets,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { MarqueeText } from './MarqueeText';
import type { LiveWeatherState } from '../hooks/useLiveWeatherClock';
import { formatLiveClockParts, type WeatherAtmosphere } from '../lib/weather';

function WeatherIcon({
  atmosphere,
  isDay,
  className = 'w-4 h-4',
}: {
  atmosphere: WeatherAtmosphere;
  isDay: boolean;
  className?: string;
}) {
  switch (atmosphere) {
    case 'storm':
      return <CloudLightning className={`${className} text-amber-500`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-600`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-sky-400`} />;
    case 'cloudy':
      return isDay ? (
        <Cloud className={`${className} text-slate-500`} />
      ) : (
        <CloudMoon className={`${className} text-slate-400`} />
      );
    case 'clear_night':
      return <Moon className={`${className} text-indigo-500`} />;
    case 'hot':
      return <Sun className={`${className} text-amber-500 drop-shadow-[0_0_4px_rgba(245,158,11,0.55)]`} />;
    case 'sunny':
    default:
      return <Sun className={`${className} text-amber-500`} />;
  }
}

export function LiveClockWeatherWidget({
  state,
  variant = 'header',
}: {
  state: LiveWeatherState;
  variant?: 'header' | 'login';
}) {
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now() + state.serverOffsetMs);
  const rootRef = useRef<HTMLDivElement>(null);

  // Local 1-second clock tick so the rest of the workspace never re-renders every second
  useEffect(() => {
    setNowMs(Date.now() + state.serverOffsetMs);
    const tick = window.setInterval(() => {
      setNowMs(Date.now() + state.serverOffsetMs);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [state.serverOffsetMs]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const { location, weather, descriptor, loading, refreshWeather } = state;
  const { dayName, dateFull, dateShort, timeHMS, tzLabel } = useMemo(
    () => formatLiveClockParts(new Date(nowMs), location.timezone),
    [nowMs, location.timezone]
  );

  const isDay = weather ? weather.isDay : true;
  const isLogin = variant === 'login';
  const cityRegionText =
    location.region && location.region.toLowerCase() !== location.city.toLowerCase()
      ? `${location.city}, ${location.region}`
      : location.city;

  const containerSurface = isLogin
    ? 'bg-slate-900/75 hover:bg-slate-900/85 text-white border-white/20 backdrop-blur-md shadow-sm'
    : descriptor.atmosphere === 'hot'
      ? 'bg-amber-50/90 hover:bg-amber-50 text-slate-800 border-amber-300/75'
      : descriptor.atmosphere === 'rain' || descriptor.atmosphere === 'storm'
        ? 'bg-slate-100/90 hover:bg-slate-100 text-slate-800 border-slate-300'
        : descriptor.atmosphere === 'cloudy'
          ? 'bg-slate-50/95 hover:bg-white text-slate-800 border-slate-300/85'
          : descriptor.atmosphere === 'clear_night'
            ? 'bg-indigo-50/85 hover:bg-indigo-50 text-slate-800 border-indigo-200/80'
            : 'bg-white/90 hover:bg-white text-slate-800 border-slate-300/85';

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-1.5 sm:gap-2 px-2 py-1 rounded-lg border transition-colors cursor-pointer text-left ${containerSurface}`}
        title={`${dayName}, ${dateFull} · ${cityRegionText} · ${descriptor.label}`}
        aria-label="Waktu langsung dan cuaca lokasi"
        aria-expanded={open}
      >
        {/* Weather Icon + Temperature */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-current/15 shrink-0">
          <WeatherIcon atmosphere={descriptor.atmosphere} isDay={isDay} className="w-3.5 h-3.5 shrink-0" />
          <div className="leading-none">
            <div className="text-[10.5px] font-bold tabular-nums whitespace-nowrap">
              {weather ? `${weather.tempC}°C` : '--°C'}
            </div>
            <div className={`hidden sm:block text-[8.5px] font-medium whitespace-nowrap mt-0.5 ${isLogin ? 'text-white/75' : 'text-slate-500'}`}>
              {descriptor.shortLabel}
            </div>
          </div>
        </div>

        {/* Live Clock (Jam : Menit : Detik) + Day & Date + City, Province */}
        <div className="leading-none min-w-0">
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-[10.5px] font-bold tabular-nums tracking-tight whitespace-nowrap">
              {timeHMS}
            </span>
            {tzLabel && (
              <span className={`hidden sm:inline text-[8px] font-semibold uppercase whitespace-nowrap ${isLogin ? 'text-sky-200' : 'text-slate-500'}`}>
                {tzLabel}
              </span>
            )}
          </div>
          <div className={`hidden md:block text-[8.5px] font-medium whitespace-nowrap mt-[2px] ${isLogin ? 'text-white/80' : 'text-slate-600'}`}>
            {dayName}, {dateShort}
          </div>
          {cityRegionText && (
            <div
              className={`hidden sm:flex items-center gap-0.5 text-[8px] font-medium mt-[1px] max-w-[140px] lg:max-w-[185px] ${isLogin ? 'text-sky-200/90' : 'text-slate-500'}`}
            >
              <MapPin className={`w-2 h-2 shrink-0 ${isLogin ? 'text-sky-300' : 'text-[#0040C0]'}`} />
              <MarqueeText className="flex-1">{cityRegionText}</MarqueeText>
            </div>
          )}
        </div>
      </button>

      {/* Compact Details Popover */}
      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-200 bg-white/98 backdrop-blur-md shadow-xl p-3.5 text-slate-800 z-50"
          role="dialog"
          aria-label="Detail waktu dan cuaca lokasi"
        >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <MapPin className="w-3 h-3 shrink-0 text-[#0040C0]" />
                <MarqueeText className="flex-1">
                  {location.city}
                  {location.region ? `, ${location.region}` : ''}
                </MarqueeText>
              </div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {timeHMS}{' '}
                <span className="text-[10px] font-sans font-semibold text-slate-500">{tzLabel}</span>
              </div>
              <div className="text-[11px] text-slate-600">
                {dayName}, {dateFull}
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0">
              <WeatherIcon atmosphere={descriptor.atmosphere} isDay={isDay} className="w-7 h-7" />
              <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {weather ? `${weather.tempC}°C` : '--'}
              </span>
            </div>
          </div>

          <div className="py-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Kondisi Cuaca</span>
              <span className="font-semibold text-slate-800">{descriptor.label}</span>
            </div>
            {weather && (
              <div className="grid grid-cols-3 gap-1.5 text-center pt-1">
                <div className="rounded-lg bg-slate-50 border border-slate-100 px-1.5 py-1.5">
                  <Thermometer className="w-3 h-3 mx-auto text-amber-500 mb-0.5" />
                  <div className="text-[10px] font-bold text-slate-800 tabular-nums">{weather.feelsLikeC}°C</div>
                  <div className="text-[9px] text-slate-500">Terasa</div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-100 px-1.5 py-1.5">
                  <Droplets className="w-3 h-3 mx-auto text-sky-500 mb-0.5" />
                  <div className="text-[10px] font-bold text-slate-800 tabular-nums">{weather.humidity}%</div>
                  <div className="text-[9px] text-slate-500">Lembap</div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-100 px-1.5 py-1.5">
                  <Wind className="w-3 h-3 mx-auto text-slate-500 mb-0.5" />
                  <div className="text-[10px] font-bold text-slate-800 tabular-nums">{weather.windKmh}</div>
                  <div className="text-[9px] text-slate-500">km/j</div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshWeather()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshWeather({ useGps: true })}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              <MapPin className="w-3 h-3" />
              <span>Lokasi GPS</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

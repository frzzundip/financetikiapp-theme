import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  classifyWeather,
  type WeatherData,
  type WeatherDescriptor,
  type WeatherLocation,
} from '../lib/weather';

const WEATHER_CACHE_KEY = 'tiki_plw_weather_cache_v1';
const WEATHER_REFRESH_MS = 10 * 60 * 1000; // 10 minutes

const FALLBACK_LOCATION: WeatherLocation = {
  city: 'Kota Palu',
  region: 'Sulawesi Tengah',
  country: 'Indonesia',
  lat: -0.8917,
  lon: 119.8707,
  timezone: 'Asia/Makassar',
  source: 'default',
};

interface CachedPayload {
  location: WeatherLocation;
  weather: WeatherData | null;
  serverOffsetMs?: number;
  savedAtMs: number;
}

// Module-level deduplication so LoginView + WorkspaceShell never fire duplicate fetches
let inFlightWeatherFetch: Promise<CachedPayload | null> | null = null;

function readWeatherCache(): CachedPayload | null {
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPayload;
    if (!parsed?.location?.timezone) return null;
    if (Date.now() - (parsed.savedAtMs || 0) > 45 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeWeatherCache(payload: CachedPayload): void {
  try {
    window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export interface LiveWeatherState {
  serverOffsetMs: number;
  location: WeatherLocation;
  weather: WeatherData | null;
  descriptor: WeatherDescriptor;
  loading: boolean;
  refreshWeather: (opts?: { useGps?: boolean }) => Promise<void>;
}

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Makassar';
  } catch {
    return 'Asia/Makassar';
  }
}

export function useLiveWeatherClock(): LiveWeatherState {
  const initialCache = useMemo(() => readWeatherCache(), []);
  const [location, setLocation] = useState<WeatherLocation>(
    initialCache?.location || {
      ...FALLBACK_LOCATION,
      timezone: getBrowserTimeZone(),
    }
  );
  const [weather, setWeather] = useState<WeatherData | null>(initialCache?.weather || null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(initialCache?.serverOffsetMs || 0);
  const [loading, setLoading] = useState<boolean>(false);
  const gpsCoordsRef = useRef<{ lat: number; lon: number } | null>(null);

  const fetchWeather = useCallback(async (coords?: { lat: number; lon: number } | null, force = false) => {
    if (!force && !coords) {
      const cached = readWeatherCache();
      if (cached && cached.weather && Date.now() - cached.savedAtMs < WEATHER_REFRESH_MS) {
        setLocation(cached.location);
        setWeather(cached.weather);
        if (typeof cached.serverOffsetMs === 'number') {
          setServerOffsetMs(cached.serverOffsetMs);
        }
        return;
      }
    }

    setLoading(true);
    try {
      if (!inFlightWeatherFetch || force || coords) {
        const tz = getBrowserTimeZone();
        const params = new URLSearchParams();
        if (tz) params.set('tz', tz);
        if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)) {
          params.set('lat', String(coords.lat));
          params.set('lon', String(coords.lon));
        }

        const run = (async (): Promise<CachedPayload | null> => {
          const resp = await fetch(`/api/weather?${params.toString()}`, {
            method: 'GET',
            credentials: 'same-origin',
          });
          if (!resp.ok) return null;
          const data = (await resp.json()) as {
            ok?: boolean;
            serverTimeMs?: number;
            location?: WeatherLocation;
            weather?: WeatherData | null;
          };
          if (!data.location) return null;
          const offset =
            typeof data.serverTimeMs === 'number' && Number.isFinite(data.serverTimeMs)
              ? data.serverTimeMs - Date.now()
              : 0;
          const payload: CachedPayload = {
            location: data.location,
            weather: data.weather || null,
            serverOffsetMs: offset,
            savedAtMs: Date.now(),
          };
          writeWeatherCache(payload);
          return payload;
        })();

        inFlightWeatherFetch = run;
        void run.finally(() => {
          if (inFlightWeatherFetch === run) inFlightWeatherFetch = null;
        });
      }

      const result = await inFlightWeatherFetch;
      if (!result) return;
      setLocation(result.location);
      if (result.weather) setWeather(result.weather);
      if (typeof result.serverOffsetMs === 'number') {
        setServerOffsetMs(result.serverOffsetMs);
      }
    } catch {
      // Keep last known reading silently
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshWeather = useCallback(
    async (opts?: { useGps?: boolean }) => {
      if (opts?.useGps && 'geolocation' in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              timeout: 7000,
              maximumAge: 600_000,
            });
          });
          gpsCoordsRef.current = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          };
          await fetchWeather(gpsCoordsRef.current, true);
          return;
        } catch {
          // Fall back to server/IP weather
        }
      }
      await fetchWeather(gpsCoordsRef.current, true);
    },
    [fetchWeather]
  );

  // Initial fetch (reuses fresh <10 min cache to prevent redundant hits) + 10-minute refresh
  useEffect(() => {
    void fetchWeather(null, false);

    const interval = window.setInterval(() => {
      void fetchWeather(gpsCoordsRef.current, true);
    }, WEATHER_REFRESH_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, [fetchWeather]);

  const descriptor = useMemo(() => classifyWeather(weather), [weather]);

  return {
    serverOffsetMs,
    location,
    weather,
    descriptor,
    loading,
    refreshWeather,
  };
}

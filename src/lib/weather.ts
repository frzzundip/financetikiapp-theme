export type WeatherAtmosphere =
  | 'sunny'
  | 'hot'
  | 'cloudy'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'clear_night';

export interface WeatherLocation {
  city: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  timezone: string;
  source: 'gps' | 'ip' | 'timezone' | 'default';
}

export interface WeatherData {
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  cloudCover: number;
  precipitationMm: number;
  weatherCode: number;
  isDay: boolean;
  fetchedAtMs: number;
}

export interface WeatherDescriptor {
  atmosphere: WeatherAtmosphere;
  label: string;
  shortLabel: string;
  headerOverlay: string;
  bannerOverlay: string;
  accentTint: string;
}

/**
 * Classifies live Open-Meteo WMO weather data into a visual atmosphere
 * used to harmonize the UI theme alongside the active holiday/monthly theme.
 */
export function classifyWeather(weather: WeatherData | null): WeatherDescriptor {
  if (!weather) {
    return {
      atmosphere: 'sunny',
      label: 'Memuat cuaca...',
      shortLabel: '--',
      headerOverlay: 'transparent',
      bannerOverlay: 'transparent',
      accentTint: 'rgba(255, 255, 255, 0)',
    };
  }

  const code = weather.weatherCode;
  const isDay = weather.isDay;
  const temp = weather.tempC;
  const cloud = weather.cloudCover;
  const hasRain = weather.precipitationMm > 0.1;

  // Thunderstorm
  if (code === 95 || code === 96 || code === 99) {
    return {
      atmosphere: 'storm',
      label: code === 95 ? 'Badai Petir' : 'Badai Petir & Hujan Es',
      shortLabel: 'Badai',
      headerOverlay: 'rgba(15, 23, 42, 0.14)',
      bannerOverlay: 'rgba(15, 23, 42, 0.28)',
      accentTint: '#334155',
    };
  }

  // Snow / Ice
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      atmosphere: 'snow',
      label: 'Salju',
      shortLabel: 'Salju',
      headerOverlay: 'rgba(226, 232, 240, 0.35)',
      bannerOverlay: 'rgba(224, 242, 254, 0.16)',
      accentTint: '#94A3B8',
    };
  }

  // Rain / Drizzle / Showers
  if (
    (code >= 51 && code <= 57) ||
    (code >= 61 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    hasRain
  ) {
    let label = 'Hujan';
    let shortLabel = 'Hujan';
    if (code >= 51 && code <= 57) {
      label = 'Gerimis';
      shortLabel = 'Gerimis';
    } else if (code === 65 || code === 82 || weather.precipitationMm >= 6) {
      label = 'Hujan Lebat';
      shortLabel = 'Hujan Lebat';
    } else if (code === 61 || code === 80) {
      label = 'Hujan Ringan';
      shortLabel = 'Hujan';
    }
    return {
      atmosphere: 'rain',
      label,
      shortLabel,
      headerOverlay: 'rgba(51, 65, 85, 0.10)',
      bannerOverlay: 'rgba(30, 58, 138, 0.20)',
      accentTint: '#475569',
    };
  }

  // Fog / Overcast / Cloudy
  if (code === 45 || code === 48) {
    return {
      atmosphere: 'cloudy',
      label: 'Berkabut',
      shortLabel: 'Kabut',
      headerOverlay: 'rgba(100, 116, 139, 0.11)',
      bannerOverlay: 'rgba(71, 85, 105, 0.20)',
      accentTint: '#64748B',
    };
  }

  if (code === 3 || cloud >= 75) {
    return {
      atmosphere: 'cloudy',
      label: 'Mendung',
      shortLabel: 'Mendung',
      headerOverlay: 'rgba(100, 116, 139, 0.12)',
      bannerOverlay: 'rgba(51, 65, 85, 0.22)',
      accentTint: '#64748B',
    };
  }

  if (code === 2 || cloud >= 45) {
    return {
      atmosphere: 'cloudy',
      label: isDay ? 'Berawan' : 'Berawan Malam',
      shortLabel: 'Berawan',
      headerOverlay: isDay ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.10)',
      bannerOverlay: isDay ? 'rgba(100, 116, 139, 0.14)' : 'rgba(15, 23, 42, 0.20)',
      accentTint: '#64748B',
    };
  }

  // Clear / Mainly clear at night
  if (!isDay) {
    return {
      atmosphere: 'clear_night',
      label: code === 0 ? 'Cerah Malam' : 'Malam Tenang',
      shortLabel: 'Malam',
      headerOverlay: 'rgba(30, 41, 59, 0.08)',
      bannerOverlay: 'rgba(15, 23, 42, 0.20)',
      accentTint: '#312E81',
    };
  }

  // Clear & Hot (terik matahari)
  if (temp >= 30 || weather.feelsLikeC >= 33) {
    return {
      atmosphere: 'hot',
      label: temp >= 33 ? 'Panas Terik' : 'Cerah Panas',
      shortLabel: 'Panas',
      headerOverlay: 'rgba(251, 191, 36, 0.14)',
      bannerOverlay: 'rgba(245, 158, 11, 0.16)',
      accentTint: '#F59E0B',
    };
  }

  // Pleasant sunny day
  return {
    atmosphere: 'sunny',
    label: code === 0 ? 'Cerah' : 'Cerah Berawan',
    shortLabel: 'Cerah',
    headerOverlay: 'rgba(253, 224, 71, 0.08)',
    bannerOverlay: 'rgba(251, 191, 36, 0.10)',
    accentTint: '#EAB308',
  };
}

/**
 * Returns a short, friendly Indonesian timezone label (WIB / WITA / WIT) when applicable.
 */
export function getShortTimezoneLabel(timeZone: string, date: Date): string {
  if (timeZone === 'Asia/Jakarta' || timeZone === 'Asia/Pontianak') return 'WIB';
  if (timeZone === 'Asia/Makassar') return 'WITA';
  if (timeZone === 'Asia/Jayapura') return 'WIT';
  try {
    const parts = new Intl.DateTimeFormat('id-ID', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone.split('/').pop() || '';
  } catch {
    return '';
  }
}

export function formatLiveClockParts(date: Date, timeZone: string): {
  dayName: string;
  dateFull: string;
  dateShort: string;
  timeHMS: string;
  tzLabel: string;
} {
  try {
    const dayName = new Intl.DateTimeFormat('id-ID', {
      timeZone,
      weekday: 'long',
    }).format(date);

    const dateFull = new Intl.DateTimeFormat('id-ID', {
      timeZone,
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(date);

    const dateShort = new Intl.DateTimeFormat('id-ID', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);

    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const hh = timeParts.find((p) => p.type === 'hour')?.value || '00';
    const mm = timeParts.find((p) => p.type === 'minute')?.value || '00';
    const ss = timeParts.find((p) => p.type === 'second')?.value || '00';

    return {
      dayName,
      dateFull,
      dateShort,
      timeHMS: `${hh === '24' ? '00' : hh} : ${mm} : ${ss}`,
      tzLabel: getShortTimezoneLabel(timeZone, date),
    };
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return {
      dayName: '',
      dateFull: date.toLocaleDateString('id-ID'),
      dateShort: date.toLocaleDateString('id-ID'),
      timeHMS: `${hh} : ${mm} : ${ss}`,
      tzLabel: '',
    };
  }
}

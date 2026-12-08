// Weather conditions and their physical & visual effects on tracks and karts.
export const WEATHERS = {
  auto: {
    id: 'auto', name: 'Track Default', icon: '🗺️',
    blurb: 'Matches the map climate',
  },
  clear: {
    id: 'clear', name: 'Clear', icon: '☀️',
    blurb: 'Dry tarmac and full grip',
    grip: 1, accel: 1, brake: 1, topSpeed: 1, offroad: 1, driftCharge: 1, wind: 0, fogScale: 1, rain: 0, snow: 0, storm: false,
  },
  rain: {
    id: 'rain', name: 'Rain', icon: '🌧️',
    blurb: 'Wet road: less grip, longer braking, faster drift charge',
    grip: 0.78, accel: 0.96, brake: 0.85, topSpeed: 0.98, offroad: 0.86, driftCharge: 1.28, wind: 0.15, fogScale: 0.78, rain: 1, snow: 0, storm: false,
  },
  storm: {
    id: 'storm', name: 'Storm', icon: '⛈️',
    blurb: 'Heavy rain, lightning & gusts: slippery corners and crosswinds',
    grip: 0.7, accel: 0.93, brake: 0.8, topSpeed: 0.96, offroad: 0.8, driftCharge: 1.38, wind: 0.55, fogScale: 0.58, rain: 1.6, snow: 0, storm: true,
  },
  snow: {
    id: 'snow', name: 'Blizzard', icon: '❄️',
    blurb: 'Icy surface and thick snow: wide slides and reduced visibility',
    grip: 0.66, accel: 0.88, brake: 0.75, topSpeed: 0.95, offroad: 0.82, driftCharge: 1.32, wind: 0.3, fogScale: 0.6, rain: 0, snow: 1.6, storm: false,
  },
  gale: {
    id: 'gale', name: 'Crosswind', icon: '💨',
    blurb: 'Strong gusts push light karts sideways and vary straight-line speed',
    grip: 0.92, accel: 0.98, brake: 0.96, topSpeed: 1, offroad: 0.95, driftCharge: 1.08, wind: 1.0, fogScale: 0.82, rain: 0, snow: 0, storm: false,
  },
};

export const WEATHER_CHOICES = Object.keys(WEATHERS);
export const TRACK_DEFAULT_WEATHER = {
  meadow: 'clear',
  frost: 'snow',
  sky: 'gale',
  canyon: 'clear',
  neon: 'rain',
  jungle: 'rain',
  magma: 'gale',
  harbor: 'clear',
  test: 'clear',
};

export function resolveWeather(choice, trackId = 'meadow') {
  if (!choice || choice === 'auto' || !Object.hasOwn(WEATHERS, choice)) {
    return WEATHERS[TRACK_DEFAULT_WEATHER[trackId] ?? 'clear'] ?? WEATHERS.clear;
  }
  return WEATHERS[choice];
}

/**
 * Dynamic wind forces at (time, road) for a kart of given weight.
 * Returns { crosswind, headwind } in m/s^2 equivalent acceleration.
 */
export function weatherWind(weather, time, road, weight = 1) {
  const w = weather?.wind ?? 0;
  if (w <= 0) return { crosswind: 0, headwind: 0 };
  const gust = Math.sin(time * 0.55) * 0.65 + Math.sin(time * 1.35 + 1.1) * 0.35;
  // Fixed world wind vector (from +x/+z quadrant) projected onto kart's local axes.
  const windX = Math.cos(time * 0.14) * w * (1 + Math.abs(gust) * 0.7) * 5.2;
  const windZ = Math.sin(time * 0.14) * w * (1 + Math.abs(gust) * 0.7) * 5.2;
  const invW = 1 / Math.max(0.65, weight);
  const tx = road?.tx ?? 0;
  const tz = road?.tz ?? 1;
  // Crosswind pushes laterally; headwind opposes forward motion.
  return {
    crosswind: (-windX * tz + windZ * tx) * invW,
    headwind: (windX * tx + windZ * tz) * 0.35 * invW,
  };
}

import type { FrostbiteRisk, Weather } from "@/types/cryoecho";

const KEY = "cryoecho:weather";

/** NWS wind-chill formula (metric): valid for T <= 10°C and wind > 4.8 km/h */
export function windChill(tempC: number, windKmh: number): number {
  if (tempC > 10 || windKmh <= 4.8) return tempC;
  const p = Math.pow(windKmh, 0.16);
  return 13.12 + 0.6215 * tempC - 11.37 * p + 0.3965 * tempC * p;
}

const TABLE: [number, FrostbiteRisk, number | null][] = [
  [-55, "extreme", 2],
  [-48, "extreme", 5],
  [-40, "severe", 10],
  [-28, "high", 30],
  [-10, "moderate", null],
  [Infinity, "low", null],
];

export function assess(tempC: number, windKmh: number) {
  const windChillC = Math.round(windChill(tempC, windKmh) * 10) / 10;
  const [, risk, frostbiteMinutes] =
    TABLE.find(([max]) => windChillC <= max) ?? TABLE[TABLE.length - 1];
  return { windChillC, risk, frostbiteMinutes };
}

function build(
  tempC: number,
  windKmh: number,
  humidity: number | null,
  source: Weather["source"],
  fetchedAt: number,
): Weather {
  return { tempC, windKmh, humidity, ...assess(tempC, windKmh), source, fetchedAt };
}

function readCache(): Weather | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const w = JSON.parse(raw) as Weather;
    return typeof w.tempC === "number" && typeof w.windKmh === "number"
      ? build(w.tempC, w.windKmh, w.humidity ?? null, "cached", w.fetchedAt)
      : null;
  } catch {
    return null;
  }
}

export async function getWeather(lat: number | null, lng: number | null): Promise<Weather> {
  if (lat != null && lng != null && (typeof navigator === "undefined" || navigator.onLine)) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
        `&current=temperature_2m,relative_humidity_2m,wind_speed_10m&wind_speed_unit=kmh`;
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(String(res.status));
      const j = (await res.json()) as {
        current: { temperature_2m: number; relative_humidity_2m?: number; wind_speed_10m: number };
      };
      const w = build(
        j.current.temperature_2m,
        j.current.wind_speed_10m,
        j.current.relative_humidity_2m ?? null,
        "live",
        Date.now(),
      );
      try {
        localStorage.setItem(KEY, JSON.stringify(w));
      } catch {
        /* storage full or blocked */
      }
      return w;
    } catch {
      /* fallback to cache */
    } finally {
      clearTimeout(t);
    }
  }
  // Offline with no cache: conservative cold-weather assumption flagged as "offline".
  return readCache() ?? build(-20, 20, null, "offline", Date.now());
}

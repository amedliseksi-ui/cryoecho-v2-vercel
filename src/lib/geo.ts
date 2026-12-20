const EARTH_RADIUS_M = 6371000;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/** Great-circle Haversine distance in meters */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLng = (lng2 - lng1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  if (meters < 10000) return `${(meters / 1000).toFixed(2)} km`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/** Initial compass bearing from point 1 to point 2 (0–360°) */
export function bearingDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const y = Math.sin((lng2 - lng1) * DEG2RAD) * Math.cos(lat2 * DEG2RAD);
  const x =
    Math.cos(lat1 * DEG2RAD) * Math.sin(lat2 * DEG2RAD) -
    Math.sin(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.cos((lng2 - lng1) * DEG2RAD);
  return (Math.atan2(y, x) * RAD2DEG + 360) % 360;
}

const CARDINALS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

export function cardinalFromBearing(deg: number): string {
  return CARDINALS[Math.round(deg / 45) % 8];
}

export function formatCoord(val: number, axis: "lat" | "lng", digits = 5): string {
  const dir = axis === "lat" ? (val >= 0 ? "N" : "S") : val >= 0 ? "E" : "W";
  return `${Math.abs(val).toFixed(digits)}° ${dir}`;
}

/** Relative age + stale-signal severity classification */
export function signalAgeInfo(updatedAt: number, now = Date.now()): {
  label: string;
  tier: "fresh" | "aging" | "stale";
  seconds: number;
} {
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  if (seconds < 20) return { label: "Just now", tier: "fresh", seconds };
  if (seconds < 60) return { label: `${seconds}s ago`, tier: "fresh", seconds };
  const mins = Math.floor(seconds / 60);
  if (mins < 3) return { label: `${mins}m ago`, tier: "fresh", seconds };
  if (mins < 10) return { label: `${mins}m ago — weak/no signal`, tier: "aging", seconds };
  if (mins < 60) return { label: `${mins}m ago — stale signal`, tier: "stale", seconds };
  const hrs = Math.floor(mins / 60);
  return { label: `${hrs}h ${mins % 60}m ago — offline`, tier: "stale", seconds };
}

/** Web Mercator helpers for slippy tile & offline vector map projection */
export function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const scale = 256 * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin(clampedLat * DEG2RAD);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPxToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = 256 * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = RAD2DEG * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: Math.max(-85.05, Math.min(85.05, lat)), lng: ((lng + 540) % 360) - 180 };
}

export function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos(lat * DEG2RAD)) / Math.pow(2, zoom);
}

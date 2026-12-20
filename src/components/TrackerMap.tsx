"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Globe, LocateFixed, MapPin, Minus, Plus, Radar, Trash2 } from "lucide-react";
import {
  bearingDegrees,
  cardinalFromBearing,
  formatCoord,
  formatDistance,
  haversineMeters,
  latLngToWorldPx,
  metersPerPixel,
  worldPxToLatLng,
} from "@/lib/geo";
import type { DeviceRole, DeviceSnapshot, HistoryPoint } from "@/types/cryoecho";

type Props = {
  deviceA: DeviceSnapshot | null;
  deviceB: DeviceSnapshot | null;
  historyA: HistoryPoint[];
  historyB: HistoryPoint[];
  online: boolean;
  demoStorm: boolean;
  focusTarget: { role: DeviceRole; nonce: number } | null;
  onClearTrails: () => void;
};

type TileItem = { key: string; url: string; x: number; y: number };

const DEFAULT_CENTER = { lat: 46.5197, lng: 7.4815 }; // Alpine winter terrain fallback

export default function TrackerMap({
  deviceA,
  deviceB,
  historyA,
  historyB,
  online,
  demoStorm,
  focusTarget,
  onClearTrails,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 360 });
  const [center, setCenter] = useState(() => {
    if (deviceA) return { lat: deviceA.lat, lng: deviceA.lng };
    if (deviceB) return { lat: deviceB.lat, lng: deviceB.lng };
    return DEFAULT_CENTER;
  });
  const [zoom, setZoom] = useState(14);
  const [useOsm, setUseOsm] = useState(true);
  const [loadedTiles, setLoadedTiles] = useState<Record<string, boolean>>({});
  const dragRef = useRef<{ x: number; y: number; lat: number; lng: number } | null>(null);
  const hasAutoFit = useRef(false);

  // Measure container responsively
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth || 640, h: el.clientHeight || 360 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-center once when both/first device locks
  useEffect(() => {
    if (hasAutoFit.current) return;
    if (deviceA && deviceB) {
      hasAutoFit.current = true;
      const id = window.setTimeout(() => {
        setCenter({ lat: (deviceA.lat + deviceB.lat) / 2, lng: (deviceA.lng + deviceB.lng) / 2 });
      }, 0);
      return () => window.clearTimeout(id);
    }
    if (deviceA) {
      hasAutoFit.current = true;
      const id = window.setTimeout(() => setCenter({ lat: deviceA.lat, lng: deviceA.lng }), 0);
      return () => window.clearTimeout(id);
    }
  }, [deviceA, deviceB]);

  // Honor explicit "Focus on map" requests
  useEffect(() => {
    if (!focusTarget) return;
    const snap = focusTarget.role === "A" ? deviceA : deviceB;
    if (!snap) return;
    const id = window.setTimeout(() => {
      setCenter({ lat: snap.lat, lng: snap.lng });
      setZoom((z) => Math.max(z, 14));
    }, 0);
    return () => window.clearTimeout(id);
  }, [focusTarget, deviceA, deviceB]);

  const showOsmTiles = useOsm && online && !demoStorm;

  // Compute screen coordinates for a lat/lng
  const centerWorld = useMemo(() => latLngToWorldPx(center.lat, center.lng, zoom), [center, zoom]);

  const toScreen = (lat: number, lng: number) => {
    const p = latLngToWorldPx(lat, lng, zoom);
    return {
      x: size.w / 2 + (p.x - centerWorld.x),
      y: size.h / 2 + (p.y - centerWorld.y),
    };
  };

  // Compute OSM tile URLs and preload safely (never rendering broken <img> tags)
  const tiles = useMemo<TileItem[]>(() => {
    if (!showOsmTiles) return [];
    const maxTile = Math.pow(2, zoom);
    const minTileX = Math.floor((centerWorld.x - size.w / 2) / 256);
    const maxTileX = Math.floor((centerWorld.x + size.w / 2) / 256);
    const minTileY = Math.max(0, Math.floor((centerWorld.y - size.h / 2) / 256));
    const maxTileY = Math.min(maxTile - 1, Math.floor((centerWorld.y + size.h / 2) / 256));
    const out: TileItem[] = [];
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
        const key = `${zoom}/${wrappedX}/${ty}`;
        out.push({
          key,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          x: Math.round(size.w / 2 + tx * 256 - centerWorld.x),
          y: Math.round(size.h / 2 + ty * 256 - centerWorld.y),
        });
      }
    }
    return out;
  }, [showOsmTiles, zoom, centerWorld, size]);

  useEffect(() => {
    if (!showOsmTiles) return;
    tiles.forEach((tile) => {
      if (loadedTiles[tile.key] !== undefined) return;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => setLoadedTiles((prev) => ({ ...prev, [tile.key]: true }));
      img.onerror = () => setLoadedTiles((prev) => ({ ...prev, [tile.key]: false }));
      img.src = tile.url;
    });
  }, [tiles, showOsmTiles, loadedTiles]);

  const anyOsmLoaded = showOsmTiles && tiles.some((t) => loadedTiles[t.key] === true);

  // Distance & bearing between paired devices
  const linkInfo = useMemo(() => {
    if (!deviceA || !deviceB) return null;
    const meters = haversineMeters(deviceA.lat, deviceA.lng, deviceB.lat, deviceB.lng);
    const deg = bearingDegrees(deviceA.lat, deviceA.lng, deviceB.lat, deviceB.lng);
    return { meters, dist: formatDistance(meters), deg: Math.round(deg), cardinal: cardinalFromBearing(deg) };
  }, [deviceA, deviceB]);

  const fitBoth = () => {
    if (deviceA && deviceB) {
      setCenter({ lat: (deviceA.lat + deviceB.lat) / 2, lng: (deviceA.lng + deviceB.lng) / 2 });
      const dist = haversineMeters(deviceA.lat, deviceA.lng, deviceB.lat, deviceB.lng);
      if (dist > 15000) setZoom(10);
      else if (dist > 5000) setZoom(12);
      else if (dist > 1800) setZoom(13);
      else if (dist > 700) setZoom(14);
      else setZoom(15);
    } else if (deviceA) {
      setCenter({ lat: deviceA.lat, lng: deviceA.lng });
      setZoom(14);
    } else if (deviceB) {
      setCenter({ lat: deviceB.lat, lng: deviceB.lng });
      setZoom(14);
    }
  };

  // Drag-to-pan handlers
  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, lat: center.lat, lng: center.lng };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    const startW = latLngToWorldPx(dragRef.current.lat, dragRef.current.lng, zoom);
    setCenter(worldPxToLatLng(startW.x - dx, startW.y - dy, zoom));
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const mpp = metersPerPixel(center.lat, zoom);
  const scaleBarMeters = (() => {
    const target = mpp * 90;
    const nice = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
    return nice.find((n) => n >= target) ?? 20000;
  })();
  const scaleBarPx = Math.max(36, Math.min(130, Math.round(scaleBarMeters / mpp)));

  const ptA = deviceA ? toScreen(deviceA.lat, deviceA.lng) : null;
  const ptB = deviceB ? toScreen(deviceB.lat, deviceB.lng) : null;

  const trailPath = (pts: HistoryPoint[]) =>
    pts
      .map((p, i) => {
        const s = toScreen(p.lat, p.lng);
        return `${i === 0 ? "M" : "L"}${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <section className="panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="panel-title">
            <MapPin className="h-4 w-4 text-[var(--accent)]" />
            Map Tracking &amp; Breadcrumb Trail
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            {anyOsmLoaded
              ? "OpenStreetMap tiles active with offline vector backup underneath."
              : "Offline vector radar active — zero blanks when connectivity drops."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {linkInfo && (
            <span className="chip border-[var(--pine)]/40 text-[var(--pine)]">
              <Compass className="h-3 w-3" />
              A → B: {linkInfo.dist} · {linkInfo.deg}° {linkInfo.cardinal}
            </span>
          )}
          <button
            type="button"
            onClick={() => setUseOsm((v) => !v)}
            className={`btn !px-2.5 !py-1 !text-[0.72rem] ${anyOsmLoaded ? "btn-on" : ""}`}
            title="Toggle optional online OpenStreetMap tiles"
          >
            {useOsm ? <Globe className="h-3.5 w-3.5" /> : <Radar className="h-3.5 w-3.5" />}
            {anyOsmLoaded ? "OSM Live" : "Vector Grid"}
          </button>
        </div>
      </div>

      {/* Interactive Map Viewport */}
      <div
        ref={containerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.max(9, Math.min(17, z + (e.deltaY < 0 ? 1 : -1))));
        }}
        className="relative h-[340px] w-full cursor-grab select-none overflow-hidden rounded-lg border border-[var(--line)] active:cursor-grabbing sm:h-[390px]"
        style={{ backgroundColor: "var(--map-bg)", touchAction: "none" }}
      >
        {/* Optional successfully-loaded OSM tiles only (no broken <img> ever) */}
        {showOsmTiles &&
          tiles.map((t) =>
            loadedTiles[t.key] === true ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={t.key}
                src={t.url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute opacity-75"
                style={{ left: t.x, top: t.y, width: 256, height: 256 }}
              />
            ) : null,
          )}

        {/* Offline Vector Topographic Radar + Trails + Pins SVG */}
        <svg width={size.w} height={size.h} className="pointer-events-none absolute inset-0">
          {/* Vector grid when OSM tiles aren't covering */}
          {!anyOsmLoaded && (
            <g>
              {Array.from({ length: Math.ceil(size.w / 64) + 1 }).map((_, i) => (
                <line
                  key={`vx-${i}`}
                  x1={i * 64}
                  y1={0}
                  x2={i * 64}
                  y2={size.h}
                  stroke="var(--grid-line)"
                  strokeWidth="1"
                />
              ))}
              {Array.from({ length: Math.ceil(size.h / 64) + 1 }).map((_, i) => (
                <line
                  key={`vy-${i}`}
                  x1={0}
                  y1={i * 64}
                  x2={size.w}
                  y2={i * 64}
                  stroke="var(--grid-line)"
                  strokeWidth="1"
                />
              ))}
              {/* Subtle topographic radar rings centered on viewport */}
              {[68, 132, 196].map((r) => (
                <circle
                  key={`ring-${r}`}
                  cx={size.w / 2}
                  cy={size.h / 2}
                  r={r}
                  fill="none"
                  stroke="var(--map-contour)"
                  strokeDasharray={r === 132 ? "3 5" : undefined}
                />
              ))}
            </g>
          )}

          {/* Device A breadcrumb trail */}
          {historyA.length > 1 && (
            <path
              d={trailPath(historyA)}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.82"
            />
          )}
          {historyA.map((p, idx) => {
            const s = toScreen(p.lat, p.lng);
            return <circle key={`ha-${idx}`} cx={s.x} cy={s.y} r="2.2" fill="var(--accent)" opacity="0.65" />;
          })}

          {/* Device B breadcrumb trail */}
          {historyB.length > 1 && (
            <path
              d={trailPath(historyB)}
              fill="none"
              stroke="var(--gold)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.85"
            />
          )}
          {historyB.map((p, idx) => {
            const s = toScreen(p.lat, p.lng);
            return <circle key={`hb-${idx}`} cx={s.x} cy={s.y} r="2.2" fill="var(--gold)" opacity="0.65" />;
          })}

          {/* Bearing vector line connecting Device A and Device B */}
          {ptA && ptB && (
            <g>
              <line
                x1={ptA.x}
                y1={ptA.y}
                x2={ptB.x}
                y2={ptB.y}
                stroke="var(--pine)"
                strokeWidth="1.6"
                strokeDasharray="5 5"
              />
            </g>
          )}

          {/* Accuracy circles */}
          {deviceA && ptA && (
            <circle
              cx={ptA.x}
              cy={ptA.y}
              r={Math.max(12, Math.min(90, deviceA.accuracy / mpp))}
              fill="var(--accent)"
              fillOpacity="0.12"
              stroke="var(--accent)"
              strokeOpacity="0.4"
              strokeWidth="1"
            />
          )}
          {deviceB && ptB && (
            <circle
              cx={ptB.x}
              cy={ptB.y}
              r={Math.max(12, Math.min(90, deviceB.accuracy / mpp))}
              fill="var(--gold)"
              fillOpacity="0.12"
              stroke="var(--gold)"
              strokeOpacity="0.4"
              strokeWidth="1"
            />
          )}

          {/* Device A pin */}
          {deviceA && ptA && (
            <g transform={`translate(${ptA.x} ${ptA.y})`}>
              <circle
                className="pulse-dot"
                r="10"
                fill="none"
                stroke={deviceA.status === "sos" ? "var(--flare)" : "var(--accent)"}
                strokeWidth="1.5"
              />
              <circle
                r="10"
                fill={deviceA.status === "sos" ? "var(--flare)" : "var(--accent)"}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text textAnchor="middle" y="4" fill="#ffffff" fontSize="10" fontWeight="700" fontFamily="monospace">
                A
              </text>
            </g>
          )}

          {/* Device B pin */}
          {deviceB && ptB && (
            <g transform={`translate(${ptB.x} ${ptB.y})`}>
              <circle
                className="pulse-dot"
                r="10"
                fill="none"
                stroke={deviceB.status === "sos" ? "var(--flare)" : "var(--gold)"}
                strokeWidth="1.5"
              />
              <circle
                r="10"
                fill={deviceB.status === "sos" ? "var(--flare)" : "var(--gold)"}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text textAnchor="middle" y="4" fill="#ffffff" fontSize="10" fontWeight="700" fontFamily="monospace">
                B
              </text>
            </g>
          )}
        </svg>

        {/* Map Controls (Top-Right) */}
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <button
            type="button"
            className="btn !h-8 !w-8 !p-0"
            onClick={() => setZoom((z) => Math.min(17, z + 1))}
            aria-label="Zoom in"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="btn !h-8 !w-8 !p-0"
            onClick={() => setZoom((z) => Math.max(9, z - 1))}
            aria-label="Zoom out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="btn !h-8 !w-8 !p-0"
            onClick={fitBoth}
            title="Fit paired devices"
            aria-label="Fit paired devices"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Center Readout & Scale Bar (Bottom) */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2">
          <div className="rounded-md border border-[var(--line)] bg-[var(--surface)]/90 px-2.5 py-1 font-mono text-[0.68rem] text-[var(--muted)] backdrop-blur-sm">
            {formatCoord(center.lat, "lat", 4)} · {formatCoord(center.lng, "lng", 4)} · z{zoom}
          </div>

          <div className="flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)]/90 px-2.5 py-1 font-mono text-[0.68rem] text-[var(--muted)] backdrop-blur-sm">
            <span
              className="inline-block h-1.5 border-b-2 border-l-2 border-r-2 border-[var(--ink)]"
              style={{ width: scaleBarPx }}
            />
            <span>{formatDistance(scaleBarMeters)}</span>
          </div>
        </div>

        {/* Offline/Storm label badge (Top-Left) */}
        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5">
          <span className="rounded-md border border-[var(--line)] bg-[var(--surface)]/90 px-2 py-1 font-mono text-[0.66rem] text-[var(--muted)] backdrop-blur-sm">
            {demoStorm
              ? "STORM MODE · OFFLINE RADAR"
              : anyOsmLoaded
                ? "© OpenStreetMap"
                : "OFFLINE VECTOR RADAR"}
          </span>
        </div>
      </div>

      {/* Legend & trail controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
            Device A trail ({historyA.length})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--gold)]" />
            Device B trail ({historyB.length})
          </span>
        </div>
        <button
          type="button"
          className="btn !px-2.5 !py-1 !text-[0.72rem]"
          onClick={onClearTrails}
          disabled={historyA.length === 0 && historyB.length === 0}
        >
          <Trash2 className="h-3 w-3" />
          Clear trails
        </button>
      </div>
    </section>
  );
}

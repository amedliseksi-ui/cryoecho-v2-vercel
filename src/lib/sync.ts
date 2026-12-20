/**
 * Dual-Device Pairing & Local Sync Layer (BroadcastChannel + Compact Payload Export)
 *
 * Allows instant real-time two-tab synchronization inside the same browser using
 * BroadcastChannel, plus compact payload copy/QR export for nearby device handoff.
 * No external server required.
 */

import type { DeviceRole, DeviceSnapshot, SignalStatus, SyncMessage } from "@/types/cryoecho";

export function generateRoomId(): string {
  const num = Math.floor(100 + Math.random() * 899);
  return `CRYO-${num}`;
}

export function normalizeRoomId(input: string): string {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12);
  return cleaned || "CRYO-482";
}

export class RoomSyncChannel {
  private channel: BroadcastChannel | null = null;
  private roomId: string;

  constructor(roomId: string, onMessage: (msg: SyncMessage) => void) {
    this.roomId = roomId;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(`cryoecho-v2:${roomId}`);
      this.channel.onmessage = (ev: MessageEvent<SyncMessage>) => {
        if (ev.data) onMessage(ev.data);
      };
    }
  }

  send(msg: SyncMessage) {
    try {
      this.channel?.postMessage(msg);
    } catch {
      /* channel closed */
    }
  }

  getRoomId() {
    return this.roomId;
  }

  close() {
    try {
      this.channel?.close();
    } catch {
      /* ignore */
    }
    this.channel = null;
  }
}

/**
 * Compact handoff payload suitable for QR scanning or SMS transfer.
 * Example: CE2|CRYO-482|A|38.53200,35.44680|12|84|OK|1734631200
 */
export function encodeCompactPayload(snap: DeviceSnapshot): string {
  const bat = snap.batteryPct != null ? Math.round(snap.batteryPct) : "-";
  const ts = Math.floor(snap.updatedAt / 1000);
  return `CE2|${snap.roomId}|${snap.role}|${snap.lat.toFixed(5)},${snap.lng.toFixed(5)}|${Math.round(snap.accuracy)}|${bat}|${snap.status.toUpperCase()}|${ts}`;
}

export function decodeCompactPayload(raw: string): DeviceSnapshot | null {
  const trimmed = raw.trim();
  const parts = trimmed.split("|");
  if (parts.length < 8 || parts[0] !== "CE2") return null;
  const roomId = normalizeRoomId(parts[1]);
  const role: DeviceRole = parts[2] === "B" ? "B" : "A";
  const [latS, lngS] = parts[3].split(",");
  const lat = Number(latS);
  const lng = Number(lngS);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  const accuracy = Math.max(1, Number(parts[4]) || 25);
  const batteryPct = parts[5] === "-" ? null : Math.max(0, Math.min(100, Number(parts[5])));
  const stRaw = parts[6].toLowerCase();
  const status: SignalStatus = stRaw === "sos" ? "sos" : stRaw === "ping" ? "ping" : "ok";
  const ts = (Number(parts[7]) || Math.floor(Date.now() / 1000)) * 1000;

  return {
    id: `${roomId}:${role}`,
    role,
    label: role === "A" ? "Device A (Field)" : "Device B (Companion)",
    roomId,
    lat,
    lng,
    accuracy,
    batteryPct,
    charging: null,
    status,
    note: "Imported via compact handoff payload",
    source: "imported",
    updatedAt: ts,
  };
}

/** Generate a realistic simulated partner position near the anchor point */
export function buildSimulatedPartner(
  roomId: string,
  partnerRole: DeviceRole,
  anchorLat: number,
  anchorLng: number,
  prev?: DeviceSnapshot | null,
  status: SignalStatus = "ok",
): DeviceSnapshot {
  // Drift slowly along a subtle alpine ridge offset (~450–900m away)
  const driftLat = (Math.random() - 0.45) * 0.0014;
  const driftLng = (Math.random() - 0.48) * 0.0018;
  const baseLat = prev ? prev.lat + driftLat : anchorLat + (partnerRole === "B" ? 0.0046 : -0.0042);
  const baseLng = prev ? prev.lng + driftLng : anchorLng + (partnerRole === "B" ? 0.0061 : -0.0054);
  const prevBat = prev?.batteryPct ?? 78;

  return {
    id: `${roomId}:${partnerRole}`,
    role: partnerRole,
    label: partnerRole === "A" ? "Device A (Field)" : "Device B (Companion)",
    roomId,
    lat: baseLat,
    lng: baseLng,
    accuracy: Math.round(9 + Math.random() * 14),
    batteryPct: Math.max(8, Math.round(prevBat - (Math.random() > 0.6 ? 1 : 0))),
    charging: false,
    status,
    note: status === "ping" ? "Partner ping check-in (simulated)" : "Simulated partner beacon update",
    source: "simulated",
    updatedAt: Date.now(),
  };
}

/** Safe Battery Status API reader (returns nulls when browser restricts it) */
export async function readBatteryInfo(): Promise<{ pct: number | null; charging: boolean | null }> {
  if (typeof navigator === "undefined") return { pct: null, charging: null };
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };
  if (typeof nav.getBattery !== "function") return { pct: null, charging: null };
  try {
    const b = await nav.getBattery();
    return { pct: Math.round(b.level * 100), charging: b.charging };
  } catch {
    return { pct: null, charging: null };
  }
}

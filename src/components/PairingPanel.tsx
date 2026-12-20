"use client";

import { useState } from "react";
import {
  Battery,
  BatteryCharging,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Radio,
  RefreshCw,
  Send,
  Users,
} from "lucide-react";
import { formatCoord, signalAgeInfo } from "@/lib/geo";
import { generateRoomId, normalizeRoomId } from "@/lib/sync";
import type { DeviceRole, DeviceSnapshot } from "@/types/cryoecho";

type Props = {
  roomId: string;
  role: DeviceRole;
  deviceA: DeviceSnapshot | null;
  deviceB: DeviceSnapshot | null;
  now: number;
  demoStorm: boolean;
  onChangeRoom: (nextRoom: string) => void;
  onChangeRole: (nextRole: DeviceRole) => void;
  onSendPing: () => void;
  onSimulatePartner: () => void;
  onFocusDevice: (role: DeviceRole) => void;
};

function DeviceCard({
  role,
  snap,
  isSelf,
  now,
  onFocus,
}: {
  role: DeviceRole;
  snap: DeviceSnapshot | null;
  isSelf: boolean;
  now: number;
  onFocus: () => void;
}) {
  const age = snap ? signalAgeInfo(snap.updatedAt, now) : null;
  const isA = role === "A";
  const accentColor = isA ? "var(--accent)" : "var(--gold)";

  const ageTone =
    age?.tier === "fresh"
      ? "var(--pine)"
      : age?.tier === "aging"
        ? "var(--gold)"
        : "var(--flare)";

  return (
    <div
      className="flex flex-col gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] p-3.5 transition-colors hover:border-[var(--line-strong)]"
      style={{ borderTop: `3px solid ${snap?.status === "sos" ? "var(--flare)" : accentColor}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[0.7rem] font-bold text-white"
              style={{ backgroundColor: snap?.status === "sos" ? "var(--flare)" : accentColor }}
            >
              {role}
            </span>
            <p className="truncate text-sm font-semibold text-[var(--ink)]">
              {isA ? "Device A · Field" : "Device B · Companion"}
            </p>
            {isSelf && <span className="chip !px-1.5 !py-0 text-[0.62rem]">YOU</span>}
          </div>
          <p className="mt-1 flex items-center gap-1.5 font-mono text-[0.68rem]" style={{ color: age ? ageTone : "var(--muted-faint)" }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: age ? ageTone : "var(--muted-faint)" }} />
            {age ? age.label : "Waiting for first fix…"}
          </p>
        </div>

        {snap?.status === "sos" && (
          <span className="chip border-[var(--flare)]/60 bg-[var(--flare-soft)] text-[var(--flare-ink)]">SOS</span>
        )}
        {snap?.status === "ping" && (
          <span className="chip border-[var(--gold)]/50 bg-[var(--gold-soft)] text-[var(--gold)]">PING</span>
        )}
      </div>

      {snap ? (
        <>
          <div className="font-mono text-xs tabular-nums text-[var(--ink)]">
            <p>
              {formatCoord(snap.lat, "lat")} · {formatCoord(snap.lng, "lng")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[0.66rem] text-[var(--muted)]">
            <span className="chip">±{Math.round(snap.accuracy)} m</span>
            <span className="chip">
              {snap.charging ? <BatteryCharging className="h-3 w-3" /> : <Battery className="h-3 w-3" />}
              {snap.batteryPct != null ? `${snap.batteryPct}%` : "N/A"}
            </span>
            <span className="chip capitalize">{snap.source}</span>
          </div>
          {snap.note && <p className="truncate text-[0.72rem] text-[var(--muted-faint)]">{snap.note}</p>}
          <button
            type="button"
            onClick={onFocus}
            className="btn mt-auto !py-1 !text-[0.72rem]"
          >
            Focus on map
          </button>
        </>
      ) : (
        <p className="py-3 text-xs text-[var(--muted-faint)]">
          No snapshot yet. Pair a second tab using the same Room ID or click &ldquo;Simulate Partner&rdquo;.
        </p>
      )}
    </div>
  );
}

export default function PairingPanel({
  roomId,
  role,
  deviceA,
  deviceB,
  now,
  demoStorm,
  onChangeRoom,
  onChangeRole,
  onSendPing,
  onSimulatePartner,
  onFocusDevice,
}: Props) {
  const [draft, setDraft] = useState(roomId);
  const [copied, setCopied] = useState(false);

  const applyRoom = () => {
    const clean = normalizeRoomId(draft);
    setDraft(clean);
    onChangeRoom(clean);
  };

  const openSecondTab = () => {
    const otherRole: DeviceRole = role === "A" ? "B" : "A";
    const url = `${window.location.origin}/?room=${encodeURIComponent(roomId)}&role=${otherRole}`;
    window.open(url, "_blank", "noopener");
  };

  const copyRoomLink = async () => {
    const otherRole: DeviceRole = role === "A" ? "B" : "A";
    const url = `${window.location.origin}/?room=${encodeURIComponent(roomId)}&role=${otherRole}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="panel panel-accent space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="panel-title">
            <Users className="h-4 w-4 text-[var(--accent)]" />
            Dual-Device Pairing &amp; Sync
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
            Live sync works across two browser tabs on the same Room ID via{" "}
            <code className="font-mono text-[var(--ink)]">BroadcastChannel</code>, persisted locally in IndexedDB.
          </p>
        </div>
        <span className="chip">
          <Radio className="h-3 w-3 text-[var(--pine)]" />
          Room: <strong className="text-[var(--ink)]">{roomId}</strong>
        </span>
      </div>

      {/* Room ID + Role controls */}
      <div className="grid gap-3 sm:grid-cols-12">
        <div className="flex gap-2 sm:col-span-6">
          <input
            className="input font-mono uppercase"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && applyRoom()}
            placeholder="CRYO-482"
            aria-label="Room ID"
          />
          <button type="button" className="btn shrink-0" onClick={applyRoom}>
            <Link2 className="h-3.5 w-3.5" />
            Join
          </button>
          <button
            type="button"
            className="btn shrink-0 !px-2.5"
            title="Generate new Room ID"
            onClick={() => {
              const id = generateRoomId();
              setDraft(id);
              onChangeRoom(id);
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg-deep)] p-1 sm:col-span-6">
          {(["A", "B"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChangeRole(r)}
              aria-pressed={role === r}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                role === r
                  ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm ring-1 ring-[var(--line-strong)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {r === "A" ? "I am Device A (Field)" : "I am Device B (Companion)"}
            </button>
          ))}
        </div>
      </div>

      {/* Paired Device Cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        <DeviceCard
          role="A"
          snap={deviceA}
          isSelf={role === "A"}
          now={now}
          onFocus={() => onFocusDevice("A")}
        />
        <DeviceCard
          role="B"
          snap={deviceB}
          isSelf={role === "B"}
          now={now}
          onFocus={() => onFocusDevice("B")}
        />
      </div>

      {/* Sync actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
        <button type="button" className="btn btn-primary !text-xs" onClick={onSendPing}>
          <Send className="h-3.5 w-3.5" />
          Ping Room
        </button>
        <button type="button" className="btn !text-xs" onClick={onSimulatePartner}>
          <RefreshCw className="h-3.5 w-3.5" />
          Simulate Partner
        </button>
        <button type="button" className="btn !text-xs" onClick={openSecondTab}>
          <ExternalLink className="h-3.5 w-3.5" />
          Open 2nd Tab ({role === "A" ? "B" : "A"})
        </button>
        <button type="button" className="btn !text-xs" onClick={copyRoomLink}>
          {copied ? <Check className="h-3.5 w-3.5 text-[var(--pine)]" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied link" : "Copy invite"}
        </button>
        {demoStorm && (
          <span className="ml-auto font-mono text-[0.68rem] text-[var(--gold)]">
            Storm mode: partner auto-sync paused
          </span>
        )}
      </div>
    </section>
  );
}

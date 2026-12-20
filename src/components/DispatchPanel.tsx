"use client";

import { useMemo, useState } from "react";
import {
  Bell,
  Check,
  Clock,
  Copy,
  Download,
  MessageSquare,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import { generateQrMatrix } from "@/lib/qr";
import { soundBank } from "@/lib/sound";
import { decodeCompactPayload, encodeCompactPayload } from "@/lib/sync";
import { formatCoord, formatDistance, haversineMeters } from "@/lib/geo";
import type { DeviceRole, DeviceSnapshot, OutboxItem } from "@/types/cryoecho";

type Props = {
  roomId: string;
  role: DeviceRole;
  deviceA: DeviceSnapshot | null;
  deviceB: DeviceSnapshot | null;
  outbox: OutboxItem[];
  online: boolean;
  demoStorm: boolean;
  onQueueDispatch: (kind: OutboxItem["kind"], note: string) => void;
  onRetryOutbox: () => void;
  onDeleteOutbox: (id: string) => void;
  onImportPayload: (snap: DeviceSnapshot) => void;
};

function QrSvg({ text }: { text: string }) {
  const matrix = useMemo(() => generateQrMatrix(text), [text]);
  if (!matrix) {
    return (
      <div className="flex h-44 w-44 items-center justify-center rounded-lg border border-[var(--line)] bg-white p-3 text-center text-xs text-slate-600">
        Payload too long for compact QR. Copy text below.
      </div>
    );
  }
  const n = matrix.length;
  const pad = 4;
  const view = n + pad * 2;
  return (
    <svg
      viewBox={`0 0 ${view} ${view}`}
      className="h-44 w-44 rounded-lg border border-[var(--line)] bg-white p-1"
      role="img"
      aria-label={`QR code for ${text}`}
      shapeRendering="crispEdges"
    >
      <rect width={view} height={view} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? <rect key={`${r}-${c}`} x={c + pad} y={r + pad} width={1} height={1} fill="#0d141c" /> : null,
        ),
      )}
    </svg>
  );
}

export default function DispatchPanel({
  roomId,
  role,
  deviceA,
  deviceB,
  outbox,
  online,
  demoStorm,
  onQueueDispatch,
  onRetryOutbox,
  onDeleteOutbox,
  onImportPayload,
}: Props) {
  const [whistling, setWhistling] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [emergencyNum, setEmergencyNum] = useState("112");
  const [companionPhone, setCompanionPhone] = useState("");
  const [dispatchNote, setDispatchNote] = useState("Need winter assistance at my last GPS fix.");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [importDraft, setImportDraft] = useState("");
  const [importFeedback, setImportFeedback] = useState("");

  const selfSnap = role === "A" ? deviceA : deviceB;
  const partnerSnap = role === "A" ? deviceB : deviceA;

  const compactPayload = useMemo(() => {
    if (!selfSnap) return "";
    return encodeCompactPayload(selfSnap);
  }, [selfSnap]);

  const smsBody = useMemo(() => {
    const lines = [`CRYOECHO ${roomId} (${role}): ${dispatchNote}`];
    if (selfSnap) {
      lines.push(
        `Pos: ${selfSnap.lat.toFixed(5)}, ${selfSnap.lng.toFixed(5)} (±${Math.round(selfSnap.accuracy)}m)`,
      );
      lines.push(`Map: https://maps.google.com/?q=${selfSnap.lat.toFixed(5)},${selfSnap.lng.toFixed(5)}`);
      if (selfSnap.batteryPct != null) lines.push(`Battery: ${selfSnap.batteryPct}%`);
    } else {
      lines.push("Pos: no GPS fix yet");
    }
    if (partnerSnap && selfSnap) {
      const dist = formatDistance(haversineMeters(selfSnap.lat, selfSnap.lng, partnerSnap.lat, partnerSnap.lng));
      lines.push(`Partner ${partnerSnap.role}: ${dist} away`);
    }
    return lines.join("\n");
  }, [roomId, role, dispatchNote, selfSnap, partnerSnap]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      soundBank.playConfirm();
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      /* ignore */
    }
  };

  const shareText = async () => {
    try {
      await navigator.share({ title: `CryoEcho ${roomId}`, text: smsBody });
    } catch {
      /* cancelled or unsupported */
    }
  };

  const toggleWhistle = () => {
    if (whistling) {
      soundBank.stopWhistle(setWhistling);
    } else {
      setMuted(false);
      soundBank.setMuted(false);
      soundBank.startWhistle(setWhistling);
    }
  };

  const handleImport = () => {
    const parsed = decodeCompactPayload(importDraft);
    if (!parsed) {
      setImportFeedback("Invalid payload. Expected CE2|ROOM|A|lat,lng|acc|bat|STATUS|ts");
      return;
    }
    onImportPayload(parsed);
    setImportFeedback(`Imported ${parsed.role} (${formatCoord(parsed.lat, "lat", 4)}, ${formatCoord(parsed.lng, "lng", 4)}).`);
    setImportDraft("");
    soundBank.playIncomingPing();
  };

  const pendingCount = outbox.filter((o) => o.status === "pending" || o.status === "failed").length;

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Local Sound Cues */}
        <section className="panel panel-flare space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="panel-title">
                <Waves className="h-4 w-4 text-[var(--flare)]" />
                Local Sound Cues
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Audible Web Audio tones strictly for <strong>nearby human-ear alerting</strong> and feedback —{" "}
                <em>not</em> cellular, radio, or satellite transmission.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                soundBank.setMuted(next);
                if (next) setWhistling(false);
              }}
              className={`btn !px-2.5 !py-1 !text-xs ${muted ? "btn-danger" : ""}`}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? "Muted" : "Audio On"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleWhistle}
              className={`btn ${whistling ? "btn-danger" : "btn-primary"}`}
            >
              <Waves className="h-4 w-4" />
              {whistling ? "Stop Distress Whistle" : "3-Blast Whistle Beacon"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => soundBank.playConfirm()}
              disabled={muted}
            >
              <Check className="h-3.5 w-3.5" />
              Confirm Chime
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => soundBank.playIncomingPing()}
              disabled={muted}
            >
              <Bell className="h-3.5 w-3.5" />
              Incoming Ping
            </button>
          </div>

          <label className="flex items-center gap-3 text-xs text-[var(--muted)]">
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                soundBank.setVolume(v);
              }}
              className="flex-1 accent-[var(--accent)]"
            />
            <span className="w-9 text-right font-mono">{Math.round(volume * 100)}%</span>
          </label>
        </section>

        {/* Quick Call / SMS Dispatch */}
        <section className="panel panel-accent space-y-4">
          <h2 className="panel-title">
            <Phone className="h-4 w-4 text-[var(--accent)]" />
            Dispatch &amp; Handoff Actions
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs text-[var(--muted)]">
              <span>Emergency #</span>
              <div className="flex gap-1">
                {["112", "911"].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setEmergencyNum(num)}
                    className={`flex-1 rounded-md border py-1.5 font-mono text-xs font-semibold ${
                      emergencyNum === num
                        ? "border-[var(--flare)] bg-[var(--flare-soft)] text-[var(--flare-ink)]"
                        : "border-[var(--line)] bg-[var(--bg-deep)] text-[var(--muted)]"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </label>

            <label className="space-y-1 text-xs text-[var(--muted)]">
              <span>Companion SMS #</span>
              <input
                className="input !py-1.5 font-mono text-xs"
                value={companionPhone}
                onChange={(e) => setCompanionPhone(e.target.value)}
                placeholder="+15550199"
                type="tel"
              />
            </label>
          </div>

          <input
            className="input text-xs"
            value={dispatchNote}
            onChange={(e) => setDispatchNote(e.target.value)}
            placeholder="Short dispatch note…"
            aria-label="Dispatch note"
          />

          <div className="flex flex-wrap gap-2">
            <a href={`tel:${emergencyNum}`} className="btn btn-danger !text-xs">
              <Phone className="h-3.5 w-3.5" />
              Call {emergencyNum}
            </a>
            <a
              href={`sms:${encodeURIComponent(companionPhone)}?body=${encodeURIComponent(smsBody)}`}
              className="btn !text-xs"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              SMS Dispatch
            </a>
            <button type="button" className="btn !text-xs" onClick={() => copyText(smsBody, "sms")}>
              {copiedKey === "sms" ? <Check className="h-3.5 w-3.5 text-[var(--pine)]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === "sms" ? "Copied" : "Copy Card"}
            </button>
            <button type="button" className="btn !text-xs" onClick={shareText}>
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>
          </div>
        </section>
      </div>

      {/* QR Compact Handoff + Offline Outbox */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="panel space-y-4 lg:col-span-5">
          <div>
            <h2 className="panel-title">
              <QrCode className="h-4 w-4 text-[var(--pine)]" />
              QR &amp; Compact Handoff
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Real offline-generated QR code (ISO/IEC 18004) encoding your latest fix for screen-to-camera handoff.
            </p>
          </div>

          <div className="flex flex-col items-center gap-3">
            {compactPayload ? (
              <>
                <QrSvg text={compactPayload} />
                <div className="flex w-full items-center gap-1.5">
                  <code className="flex-1 truncate rounded border border-[var(--line)] bg-[var(--bg-deep)] px-2.5 py-1.5 font-mono text-[0.68rem] text-[var(--ink)]">
                    {compactPayload}
                  </code>
                  <button
                    type="button"
                    className="btn shrink-0 !px-2.5 !py-1.5 !text-xs"
                    onClick={() => copyText(compactPayload, "payload")}
                  >
                    {copiedKey === "payload" ? <Check className="h-3.5 w-3.5 text-[var(--pine)]" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </>
            ) : (
              <p className="py-6 text-xs text-[var(--muted-faint)]">Acquire a location fix to generate QR payload.</p>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--line)] pt-3">
            <p className="eyebrow">Import partner payload</p>
            <div className="flex gap-2">
              <input
                className="input !py-1.5 font-mono text-xs"
                value={importDraft}
                onChange={(e) => setImportDraft(e.target.value)}
                placeholder="CE2|CRYO-482|B|..."
              />
              <button type="button" className="btn shrink-0 !py-1.5 !text-xs" onClick={handleImport}>
                <Download className="h-3.5 w-3.5" />
                Load
              </button>
            </div>
            {importFeedback && <p className="font-mono text-[0.68rem] text-[var(--accent)]">{importFeedback}</p>}
          </div>
        </section>

        {/* Offline Outbox Queue */}
        <section className="panel flex flex-col gap-4 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="panel-title">
                <Send className="h-4 w-4 text-[var(--accent)]" />
                Offline SOS Outbox Queue
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Stores dispatches in IndexedDB while offline or in Storm Mode. Retries automatically when connectivity
                resumes (local relay demo — no remote emergency server attached).
              </p>
            </div>
            <span className="chip">
              {pendingCount > 0 ? `${pendingCount} pending` : "Queue clear"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-danger !text-xs"
              onClick={() => onQueueDispatch("sos", dispatchNote)}
            >
              Queue SOS Dispatch
            </button>
            <button
              type="button"
              className="btn !text-xs"
              onClick={() => onQueueDispatch("checkin", "Safe check-in with latest coordinates.")}
            >
              Queue Check-in
            </button>
            <button
              type="button"
              className="btn !text-xs"
              onClick={onRetryOutbox}
              disabled={pendingCount === 0}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Pending ({pendingCount})
            </button>
            {(!online || demoStorm) && (
              <span className="self-center font-mono text-[0.68rem] text-[var(--gold)]">
                {demoStorm ? "Storm mode active — items stay queued" : "Offline — will retry on reconnect"}
              </span>
            )}
          </div>

          {outbox.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--line-strong)] py-10 text-center text-xs text-[var(--muted-faint)]">
              No queued dispatches yet. Toggle Storm Mode and click &ldquo;Queue SOS Dispatch&rdquo; to test offline queuing.
            </div>
          ) : (
            <ul className="max-h-72 divide-y divide-[var(--line)] overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--surface-raised)]">
              {outbox.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`chip uppercase ${
                          item.status === "sent"
                            ? "border-[var(--pine)]/50 text-[var(--pine)]"
                            : "border-[var(--gold)]/55 text-[var(--gold)]"
                        }`}
                      >
                        {item.status === "sent" ? "Relayed (local)" : "Queued"}
                      </span>
                      <span className="font-mono font-semibold uppercase text-[var(--ink)]">{item.kind}</span>
                      <span className="font-mono text-[0.66rem] text-[var(--muted-faint)]">
                        <Clock className="mr-0.5 inline h-3 w-3" />
                        {new Date(item.createdAt).toLocaleTimeString()} · #{item.attempts}
                      </span>
                    </div>
                    <p className="truncate text-[var(--muted)]">{item.message}</p>
                    {item.lat != null && item.lng != null && (
                      <p className="font-mono text-[0.66rem] text-[var(--muted-faint)]">
                        {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteOutbox(item.id)}
                    className="rounded p-1 text-[var(--muted-faint)] hover:bg-white/5 hover:text-[var(--flare)]"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

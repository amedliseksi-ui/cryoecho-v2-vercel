"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BatteryCharging,
  BookOpen,
  CheckSquare,
  CloudSnow,
  Database,
  Map as MapIcon,
  Moon,
  Radio,
  ShieldAlert,
  Snowflake,
  Sun,
  Thermometer,
  Wifi,
  WifiOff,
  Wind,
  Zap,
} from "lucide-react";
import { LogoWordmark } from "@/components/Logo";
import PairingPanel from "@/components/PairingPanel";
import TrackerMap from "@/components/TrackerMap";
import KnowledgeQA from "@/components/KnowledgeQA";
import DispatchPanel from "@/components/DispatchPanel";
import ChecklistDrawer from "@/components/ChecklistDrawer";
import { OfflineBadge } from "@/components/SwRegistrar";
import { useTheme } from "@/components/ThemeProvider";
import {
  appendHistory,
  clearRoomHistory,
  deleteOutboxItem,
  getOutboxItems,
  getRoomDevices,
  getRoomHistory,
  getStorageEngine,
  saveDeviceSnapshot,
  saveOutboxItem,
} from "@/lib/db";
import {
  buildSimulatedPartner,
  normalizeRoomId,
  readBatteryInfo,
  RoomSyncChannel,
} from "@/lib/sync";
import { soundBank } from "@/lib/sound";
import { getWeather } from "@/lib/weather";
import type {
  DeviceRole,
  DeviceSnapshot,
  HistoryPoint,
  OutboxItem,
  Weather,
} from "@/types/cryoecho";

type TabId = "tracker" | "qa" | "dispatch" | "checklists";

const DEFAULT_LAT = 46.5197;
const DEFAULT_LNG = 7.4815;

export default function HomePage() {
  const { theme, toggleTheme, snowfall, setSnowfall, batterySaver, setBatterySaver, demoStorm, setDemoStorm } =
    useTheme();

  const [activeTab, setActiveTab] = useState<TabId>("tracker");
  const [roomId, setRoomId] = useState("CRYO-482");
  const [role, setRole] = useState<DeviceRole>("A");
  const [deviceA, setDeviceA] = useState<DeviceSnapshot | null>(null);
  const [deviceB, setDeviceB] = useState<DeviceSnapshot | null>(null);
  const [historyA, setHistoryA] = useState<HistoryPoint[]>([]);
  const [historyB, setHistoryB] = useState<HistoryPoint[]>([]);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [online, setOnline] = useState(true);
  const [storageEngine, setStorageEngine] = useState<"indexeddb" | "localstorage">("indexeddb");
  const [now, setNow] = useState<number>(0);
  const [sosActive, setSosActive] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ role: DeviceRole; nonce: number } | null>(null);
  const [toast, setToast] = useState("");

  const syncRef = useRef<RoomSyncChannel | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const partnerRef = useRef<{ A: DeviceSnapshot | null; B: DeviceSnapshot | null }>({ A: null, B: null });
  const demoStormRef = useRef(demoStorm);
  const roleRef = useRef(role);
  const roomRef = useRef(roomId);

  useEffect(() => {
    partnerRef.current = { A: deviceA, B: deviceB };
  }, [deviceA, deviceB]);
  useEffect(() => {
    demoStormRef.current = demoStorm;
  }, [demoStorm]);
  useEffect(() => {
    roleRef.current = role;
    roomRef.current = roomId;
  }, [role, roomId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3200);
  }, []);

  // Live clock tick for stale-signal indicators + initial URL query params (?room=CRYO-482&role=B)
  useEffect(() => {
    const initId = window.setTimeout(() => {
      setNow(Date.now());
      setOnline(navigator.onLine);
      const params = new URLSearchParams(window.location.search);
      const qRoom = params.get("room");
      const qRole = params.get("role");
      if (qRoom) setRoomId(normalizeRoomId(qRoom));
      if (qRole === "A" || qRole === "B") setRole(qRole);
      getStorageEngine().then(setStorageEngine);
      getOutboxItems().then(setOutbox);
    }, 0);

    const tick = window.setInterval(() => setNow(Date.now()), 5000);
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);

    return () => {
      window.clearTimeout(initId);
      window.clearInterval(tick);
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  // Persist a device snapshot and append breadcrumb point
  const commitSnapshot = useCallback(async (snap: DeviceSnapshot, broadcast = false) => {
    if (snap.role === "A") setDeviceA(snap);
    else setDeviceB(snap);

    await saveDeviceSnapshot(snap);
    const point: Omit<HistoryPoint, "id"> = {
      key: `${snap.roomId}:${snap.role}`,
      roomId: snap.roomId,
      role: snap.role,
      lat: snap.lat,
      lng: snap.lng,
      accuracy: snap.accuracy,
      status: snap.status,
      timestamp: snap.updatedAt,
    };
    await appendHistory(point);
    if (snap.role === "A") {
      setHistoryA((prev) => [...prev, point].slice(-80));
    } else {
      setHistoryB((prev) => [...prev, point].slice(-80));
    }
    if (broadcast && !demoStormRef.current) {
      syncRef.current?.send({ type: "SNAPSHOT", payload: snap });
    }
  }, []);

  // Load room data & attach BroadcastChannel whenever roomId changes
  useEffect(() => {
    let dead = false;
    getRoomDevices(roomId).then(async (devs) => {
      if (dead) return;
      if (devs.A) setDeviceA(devs.A);
      else {
        // Seed crisp initial Device A snapshot near alpine default for instant demoability
        const bat = await readBatteryInfo();
        const seedA: DeviceSnapshot = {
          id: `${roomId}:A`,
          role: "A",
          label: "Device A (Field)",
          roomId,
          lat: DEFAULT_LAT,
          lng: DEFAULT_LNG,
          accuracy: 16,
          batteryPct: bat.pct ?? 84,
          charging: bat.charging,
          status: "ok",
          note: "Seeded demo trailhead fix (awaiting live GPS)",
          source: "simulated",
          updatedAt: Date.now() - 25_000,
        };
        if (!dead) await commitSnapshot(seedA, false);
      }

      if (devs.B) setDeviceB(devs.B);
      else {
        // Seed Device B slightly stale (~4m ago) so stale-signal UI is immediately meaningful
        const seedB = buildSimulatedPartner(roomId, "B", devs.A?.lat ?? DEFAULT_LAT, devs.A?.lng ?? DEFAULT_LNG);
        seedB.updatedAt = Date.now() - 4 * 60 * 1000;
        seedB.note = "Base cabin last known ping";
        if (!dead) await commitSnapshot(seedB, false);
      }
    });

    getRoomHistory(roomId).then((hist) => {
      if (!dead) {
        setHistoryA(hist.A);
        setHistoryB(hist.B);
      }
    });

    const channel = new RoomSyncChannel(roomId, (msg) => {
      if (msg.type === "SNAPSHOT") {
        void commitSnapshot(msg.payload, false);
        if (msg.payload.role !== roleRef.current) {
          soundBank.playIncomingPing();
          showToast(`Update received from Device ${msg.payload.role}`);
        }
      } else if (msg.type === "PING_REQUEST" && msg.from !== roleRef.current) {
        soundBank.playIncomingPing();
        showToast(`Ping request from Device ${msg.from}`);
        const mine = msg.from === "A" ? partnerRef.current.B : partnerRef.current.A;
        if (mine && !demoStormRef.current) {
          channel.send({ type: "SNAPSHOT", payload: { ...mine, updatedAt: Date.now() } });
        }
      } else if (msg.type === "SOS_ALERT" && msg.from !== roleRef.current) {
        soundBank.playIncomingPing();
        setSosActive(true);
        showToast(`SOS alert from Device ${msg.from}!`);
      }
    });
    syncRef.current = channel;

    return () => {
      dead = true;
      channel.close();
      syncRef.current = null;
    };
  }, [roomId, commitSnapshot, showToast]);

  // Live Geolocation watcher updating current device role
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      async (p) => {
        const bat = await readBatteryInfo();
        const stormMode = demoStormRef.current;
        const snap: DeviceSnapshot = {
          id: `${roomRef.current}:${roleRef.current}`,
          role: roleRef.current,
          label: roleRef.current === "A" ? "Device A (Field)" : "Device B (Companion)",
          roomId: roomRef.current,
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: stormMode ? Math.max(p.coords.accuracy, 165) : p.coords.accuracy,
          batteryPct: bat.pct,
          charging: bat.charging,
          status: sosActive ? "sos" : "ok",
          note: stormMode ? "Weak GPS accuracy (Storm Mode)" : "Live satellite fix",
          source: "live",
          updatedAt: Date.now(),
        };
        void commitSnapshot(snap, true);
      },
      () => {
        /* keep cached/simulated fix silently */
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [commitSnapshot, sosActive]);

  // Weather polling for Device A / default location (skips live fetch during Demo Storm)
  const wLat = deviceA ? Math.round(deviceA.lat * 100) / 100 : DEFAULT_LAT;
  const wLng = deviceA ? Math.round(deviceA.lng * 100) / 100 : DEFAULT_LNG;

  useEffect(() => {
    let dead = false;
    if (demoStorm) return;
    getWeather(wLat, wLng).then((w) => {
      if (!dead) setWeather(w);
    });
    return () => {
      dead = true;
    };
  }, [wLat, wLng, online, demoStorm]);

  // Outbox queue & auto-flush when online & NOT in Demo Storm
  const flushOutbox = useCallback(
    async (items: OutboxItem[]) => {
      if (!online || demoStorm) return;
      const pending = items.filter((i) => i.status === "pending" || i.status === "failed");
      if (pending.length === 0) return;

      const updated: OutboxItem[] = [];
      for (const item of items) {
        if (item.status === "pending" || item.status === "failed") {
          const sent: OutboxItem = {
            ...item,
            status: "sent",
            attempts: item.attempts + 1,
            lastAttemptAt: Date.now(),
          };
          await saveOutboxItem(sent);
          updated.push(sent);
        } else {
          updated.push(item);
        }
      }
      setOutbox(updated);
      soundBank.playConfirm();
      showToast(`Relayed ${pending.length} queued dispatch(es) locally.`);
    },
    [online, demoStorm, showToast],
  );

  useEffect(() => {
    if (online && !demoStorm && outbox.some((i) => i.status === "pending")) {
      const id = window.setTimeout(() => void flushOutbox(outbox), 1200);
      return () => window.clearTimeout(id);
    }
  }, [online, demoStorm, outbox, flushOutbox]);

  const queueDispatch = useCallback(
    async (kind: OutboxItem["kind"], note: string) => {
      const self = role === "A" ? deviceA : deviceB;
      const shouldRelayNow = online && !demoStorm;
      const item: OutboxItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        role,
        kind,
        message: note,
        lat: self?.lat ?? null,
        lng: self?.lng ?? null,
        createdAt: Date.now(),
        status: shouldRelayNow ? "sent" : "pending",
        attempts: shouldRelayNow ? 1 : 0,
        lastAttemptAt: shouldRelayNow ? Date.now() : undefined,
      };
      await saveOutboxItem(item);
      setOutbox((prev) => [item, ...prev]);
      if (shouldRelayNow) {
        soundBank.playConfirm();
        showToast(`${kind.toUpperCase()} relayed via local BroadcastChannel.`);
      } else {
        soundBank.playQueueTone();
        showToast(`${kind.toUpperCase()} queued offline in IndexedDB.`);
      }
    },
    [role, deviceA, deviceB, online, demoStorm, roomId, showToast],
  );

  const handleSendPing = useCallback(async () => {
    const self = role === "A" ? deviceA : deviceB;
    const bat = await readBatteryInfo();
    const snap: DeviceSnapshot = {
      id: `${roomId}:${role}`,
      role,
      label: role === "A" ? "Device A (Field)" : "Device B (Companion)",
      roomId,
      lat: self ? self.lat + (Math.random() - 0.5) * 0.00025 : DEFAULT_LAT,
      lng: self ? self.lng + (Math.random() - 0.5) * 0.00025 : DEFAULT_LNG,
      accuracy: demoStorm ? 180 : Math.round(10 + Math.random() * 12),
      batteryPct: bat.pct ?? self?.batteryPct ?? 82,
      charging: bat.charging ?? self?.charging ?? null,
      status: sosActive ? "sos" : "ping",
      note: demoStorm ? "Ping sent during Storm Mode (queued)" : `Manual ping from Device ${role}`,
      source: self?.source === "live" ? "live" : "simulated",
      updatedAt: Date.now(),
    };
    await commitSnapshot(snap, true);
    syncRef.current?.send({ type: "PING_REQUEST", roomId, from: role, sentAt: Date.now() });
    await queueDispatch("ping", snap.note);
  }, [role, deviceA, deviceB, roomId, demoStorm, sosActive, commitSnapshot, queueDispatch]);

  const handleSimulatePartner = useCallback(async () => {
    const partnerRole: DeviceRole = role === "A" ? "B" : "A";
    const anchor = role === "A" ? deviceA : deviceB;
    const prev = partnerRole === "A" ? deviceA : deviceB;
    const next = buildSimulatedPartner(
      roomId,
      partnerRole,
      anchor?.lat ?? DEFAULT_LAT,
      anchor?.lng ?? DEFAULT_LNG,
      prev,
      "ping",
    );
    await commitSnapshot(next, false);
    soundBank.playIncomingPing();
    showToast(`Simulated update from Device ${partnerRole}.`);
  }, [role, deviceA, deviceB, roomId, commitSnapshot, showToast]);

  const handleToggleSos = useCallback(async () => {
    const next = !sosActive;
    setSosActive(next);
    const self = role === "A" ? deviceA : deviceB;
    if (self) {
      await commitSnapshot(
        {
          ...self,
          status: next ? "sos" : "ok",
          note: next ? "Manual SOS activated" : "SOS cleared",
          updatedAt: Date.now(),
        },
        true,
      );
    }
    if (next) {
      syncRef.current?.send({
        type: "SOS_ALERT",
        roomId,
        from: role,
        note: "Emergency SOS triggered",
        sentAt: Date.now(),
      });
      await queueDispatch("sos", `Emergency SOS from Device ${role}`);
      setActiveTab("dispatch");
    } else {
      soundBank.playConfirm();
      showToast("SOS cleared.");
    }
  }, [sosActive, role, deviceA, deviceB, roomId, commitSnapshot, queueDispatch, showToast]);

  const handleImportPayload = useCallback(
    async (snap: DeviceSnapshot) => {
      await commitSnapshot({ ...snap, roomId, id: `${roomId}:${snap.role}` }, false);
      setFocusTarget({ role: snap.role, nonce: Date.now() });
      showToast(`Imported Device ${snap.role} fix to map.`);
    },
    [roomId, commitSnapshot, showToast],
  );

  const handleClearTrails = useCallback(async () => {
    await clearRoomHistory(roomId);
    setHistoryA([]);
    setHistoryB([]);
    showToast("Cleared local breadcrumb trails.");
  }, [roomId, showToast]);

  const handleToggleStorm = () => {
    const next = !demoStorm;
    setDemoStorm(next);
    if (next) {
      soundBank.playQueueTone();
      showToast("Demo Storm ON: weak signal, offline radar & outbox queuing active.");
    } else {
      soundBank.playConfirm();
      showToast("Storm cleared: online sync & tile layer resumed.");
    }
  };

  const pendingCount = useMemo(
    () => outbox.filter((o) => o.status === "pending" || o.status === "failed").length,
    [outbox],
  );

  const riskLabel = weather
    ? weather.risk === "extreme"
      ? "Extreme"
      : weather.risk === "severe"
        ? "Severe"
        : weather.risk === "high"
          ? "High"
          : weather.risk === "moderate"
            ? "Moderate"
            : "Low"
    : "—";

  const tabs: { id: TabId; label: string; icon: typeof MapIcon; badge?: string }[] = [
    { id: "tracker", label: "Tracking & Pairing", icon: MapIcon },
    { id: "qa", label: "Offline Q&A", icon: BookOpen },
    { id: "dispatch", label: "Sound & Dispatch", icon: Radio, badge: pendingCount > 0 ? String(pendingCount) : undefined },
    { id: "checklists", label: "Checklists", icon: CheckSquare },
  ];

  return (
    <div className="relative z-20 flex min-h-screen flex-col">
      {/* Persistent Top Command Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--surface)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <LogoWordmark size={32} />

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Network Status */}
            <span
              className={`chip ${
                demoStorm || !online
                  ? "border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[var(--gold)]"
                  : "border-[var(--pine)]/45 text-[var(--pine)]"
              }`}
            >
              {demoStorm ? (
                <CloudSnow className="h-3 w-3" />
              ) : online ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {demoStorm ? "Storm / Weak" : online ? "Online" : "Offline"}
            </span>

            {/* 1-Click Demo Storm Toggle */}
            <button
              type="button"
              onClick={handleToggleStorm}
              aria-pressed={demoStorm}
              className={`btn !px-2.5 !py-1.5 !text-[0.72rem] ${
                demoStorm
                  ? "border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold)]"
                  : ""
              }`}
              title="Simulate weak GPS, offline vector radar, and queued SOS outbox"
            >
              <CloudSnow className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{demoStorm ? "Storm On" : "Demo Storm"}</span>
            </button>

            {/* Dual Theme Toggle: Daily Snow / Winterfest Night */}
            <button
              type="button"
              onClick={toggleTheme}
              className="btn !px-2.5 !py-1.5 !text-[0.72rem]"
              title="Switch between Daily Snow and Winterfest Night"
            >
              {theme === "night" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{theme === "night" ? "Daily Snow" : "Winterfest"}</span>
            </button>

            {/* Snowfall Toggle */}
            <button
              type="button"
              onClick={() => setSnowfall(!snowfall)}
              aria-pressed={snowfall && !batterySaver}
              className={`btn !px-2 !py-1.5 !text-[0.72rem] ${snowfall && !batterySaver ? "btn-on" : ""}`}
              title="Toggle subtle CSS snowfall"
              aria-label="Toggle snowfall"
            >
              <Snowflake className="h-3.5 w-3.5" />
            </button>

            {/* Battery Saver / Reduced Motion Toggle */}
            <button
              type="button"
              onClick={() => setBatterySaver(!batterySaver)}
              aria-pressed={batterySaver}
              className={`btn !px-2 !py-1.5 !text-[0.72rem] ${batterySaver ? "btn-pine" : ""}`}
              title="Reduced Motion / Battery Saver"
              aria-label="Battery Saver and Reduced Motion"
            >
              <Zap className="h-3.5 w-3.5" />
            </button>

            {/* SOS Toggle */}
            <button
              type="button"
              onClick={handleToggleSos}
              className={`btn !px-3 !py-1.5 !text-[0.72rem] ${sosActive ? "bg-[var(--flare)] border-[var(--flare)] text-white" : "btn-danger"}`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {sosActive ? "SOS Active" : "SOS"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 pb-12 pt-5 sm:px-6">
        {/* Active Demo Storm / SOS Notice Bars */}
        {demoStorm && (
          <div className="storm-banner flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] px-4 py-2.5 text-xs">
            <p className="flex items-center gap-2 font-medium text-[var(--gold)]">
              <CloudSnow className="h-4 w-4 shrink-0" />
              <span>
                <strong>Demo Storm Active:</strong> Simulated weak/no signal. Map fell back to offline vector radar,
                partner updates paused, and new dispatches queue in IndexedDB.
              </span>
            </p>
            <button type="button" className="btn !py-1 !text-[0.7rem]" onClick={handleToggleStorm}>
              Clear Storm
            </button>
          </div>
        )}

        {sosActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--flare)]/60 bg-[var(--flare-soft)] px-4 py-2.5 text-xs">
            <p className="flex items-center gap-2 font-semibold text-[var(--flare-ink)]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--flare)]" />
              SOS active on Room {roomId} (Device {role}). Use Dispatch controls for 112/911 call, SMS, QR handoff, or
              audible whistle.
            </p>
            <button type="button" className="btn !py-1 !text-[0.7rem]" onClick={handleToggleSos}>
              Clear SOS
            </button>
          </div>
        )}

        {/* Compact Status & Weather Strip */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="panel flex items-center justify-between gap-3 !py-3">
            <div>
              <p className="eyebrow">Wind Chill</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {weather ? `${weather.windChillC}°C` : "—"}
              </p>
            </div>
            <div className="text-right">
              <span className="chip">
                <Thermometer className="h-3 w-3 text-[var(--accent)]" />
                {riskLabel}
              </span>
              {weather && (
                <p className="mt-1 flex items-center justify-end gap-1 font-mono text-[0.65rem] text-[var(--muted-faint)]">
                  <Wind className="h-3 w-3" /> {weather.windKmh} km/h
                </p>
              )}
            </div>
          </div>

          <div className="panel flex items-center justify-between gap-3 !py-3">
            <div>
              <p className="eyebrow">Local Database</p>
              <p className="font-display text-lg font-semibold capitalize text-[var(--ink)]">{storageEngine}</p>
            </div>
            <Database className="h-5 w-5 text-[var(--pine)]" />
          </div>

          <div className="panel flex items-center justify-between gap-3 !py-3">
            <div>
              <p className="eyebrow">Breadcrumbs Stored</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {historyA.length + historyB.length}
              </p>
            </div>
            <span className="chip">A:{historyA.length} · B:{historyB.length}</span>
          </div>

          <div className="panel flex items-center justify-between gap-3 !py-3">
            <div>
              <p className="eyebrow">Power &amp; Motion</p>
              <p className="font-display text-lg font-semibold text-[var(--ink)]">
                {batterySaver ? "Battery Saver" : "Standard"}
              </p>
            </div>
            <BatteryCharging className="h-5 w-5 text-[var(--gold)]" />
          </div>
        </section>

        {/* Tabbed Workspace Navigation */}
        <nav
          aria-label="Workspace sections"
          className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-all sm:text-sm ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/40"
                    : "text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="rounded bg-[var(--gold-soft)] px-1.5 py-0.5 font-mono text-[0.64rem] font-semibold text-[var(--gold)]">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Tab Content */}
        <div key={activeTab} className="view-enter">
          {activeTab === "tracker" && (
            <div className="space-y-5">
              <TrackerMap
                deviceA={deviceA}
                deviceB={deviceB}
                historyA={historyA}
                historyB={historyB}
                online={online}
                demoStorm={demoStorm}
                focusTarget={focusTarget}
                onClearTrails={handleClearTrails}
              />
              <PairingPanel
                roomId={roomId}
                role={role}
                deviceA={deviceA}
                deviceB={deviceB}
                now={now}
                demoStorm={demoStorm}
                onChangeRoom={(next) => {
                  setRoomId(next);
                  soundBank.playConfirm();
                  showToast(`Switched to room ${next}.`);
                }}
                onChangeRole={(next) => {
                  setRole(next);
                  soundBank.playConfirm();
                  showToast(`Active role set to Device ${next}.`);
                }}
                onSendPing={handleSendPing}
                onSimulatePartner={handleSimulatePartner}
                onFocusDevice={(r) => setFocusTarget({ role: r, nonce: Date.now() })}
              />
            </div>
          )}

          {activeTab === "qa" && <KnowledgeQA />}

          {activeTab === "dispatch" && (
            <DispatchPanel
              roomId={roomId}
              role={role}
              deviceA={deviceA}
              deviceB={deviceB}
              outbox={outbox}
              online={online}
              demoStorm={demoStorm}
              onQueueDispatch={queueDispatch}
              onRetryOutbox={() => void flushOutbox(outbox)}
              onDeleteOutbox={async (id) => {
                await deleteOutboxItem(id);
                setOutbox((prev) => prev.filter((o) => o.id !== id));
              }}
              onImportPayload={handleImportPayload}
            />
          )}

          {activeTab === "checklists" && <ChecklistDrawer />}
        </div>
      </main>

      {/* Honest Footer */}
      <footer className="border-t border-[var(--line)] bg-[var(--surface)]/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-medium text-[var(--ink)]">
              CryoEcho v2 · Hackstead: Winterfest (Winter Emergency Services)
            </p>
            <p className="text-[0.72rem] text-[var(--muted-faint)]">
              Browser prototype: sound cues are local/nearby only; pairing uses BroadcastChannel + local DB without an
              external server. Always prioritize 112 / 911 in real emergencies.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <OfflineBadge />
            <span className="chip font-mono">Winterfest Edition</span>
          </div>
        </div>
      </footer>

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[var(--accent)]/50 bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--ink)] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

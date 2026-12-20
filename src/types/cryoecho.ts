export type ThemeMode = "snow" | "night";

export type DeviceRole = "A" | "B";

export type SignalStatus = "ok" | "ping" | "sos";

export type PositionSource = "live" | "cached" | "simulated" | "imported";

export type DeviceSnapshot = {
  id: string;
  role: DeviceRole;
  label: string;
  roomId: string;
  lat: number;
  lng: number;
  accuracy: number;
  batteryPct: number | null;
  charging: boolean | null;
  status: SignalStatus;
  note: string;
  source: PositionSource;
  updatedAt: number;
};

export type HistoryPoint = {
  id?: number;
  key: string; // `${roomId}:${role}`
  roomId: string;
  role: DeviceRole;
  lat: number;
  lng: number;
  accuracy: number;
  status: SignalStatus;
  timestamp: number;
};

export type OutboxItem = {
  id: string;
  roomId: string;
  role: DeviceRole;
  kind: "sos" | "ping" | "checkin";
  message: string;
  lat: number | null;
  lng: number | null;
  createdAt: number;
  status: "pending" | "sent" | "failed";
  attempts: number;
  lastAttemptAt?: number;
};

export type KBCategory =
  | "hypothermia"
  | "frostbite"
  | "carbon-monoxide"
  | "vehicle"
  | "outage"
  | "holiday";

export type KBArticle = {
  id: string;
  category: KBCategory;
  title: string;
  summary: string;
  urgency: "critical" | "high" | "advisory";
  keywords: string[];
  symptoms: string[];
  steps: string[];
  avoid: string[];
  callEmergencyWhen: string;
};

export type QAResult = {
  article: KBArticle;
  score: number;
  matchedTerms: string[];
};

export type ChecklistState = Record<string, boolean>;

export type ChecklistItem = { id: string; label: string };

export type ChecklistGroup = {
  id: "hypo" | "frost" | "vehicle" | "power" | "holiday";
  title: string;
  summary: string;
  items: ChecklistItem[];
};

export type SyncMessage =
  | { type: "SNAPSHOT"; payload: DeviceSnapshot }
  | { type: "PING_REQUEST"; roomId: string; from: DeviceRole; sentAt: number }
  | { type: "SOS_ALERT"; roomId: string; from: DeviceRole; note: string; sentAt: number };

export type FrostbiteRisk = "low" | "moderate" | "high" | "severe" | "extreme";

export type Weather = {
  tempC: number;
  windKmh: number;
  humidity: number | null;
  windChillC: number;
  risk: FrostbiteRisk;
  frostbiteMinutes: number | null;
  source: "live" | "cached" | "offline";
  fetchedAt: number;
};

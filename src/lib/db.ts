/**
 * Offline Local Database for CryoEcho v2
 * Uses IndexedDB as the primary store with transparent localStorage fallback.
 */

import type { ChecklistState, DeviceRole, DeviceSnapshot, HistoryPoint, OutboxItem } from "@/types/cryoecho";

const DB_NAME = "cryoecho-v2";
const DB_VERSION = 1;

const LS_PREFIX = "cryoecho-v2:";
const MAX_HISTORY_PER_DEVICE = 80;

function hasIDB(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDB(): Promise<IDBDatabase | null> {
  if (!hasIDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("devices")) {
          db.createObjectStore("devices", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("history")) {
          const store = db.createObjectStore("history", { keyPath: "id", autoIncrement: true });
          store.createIndex("by_key", "key", { unique: false });
        }
        if (!db.objectStoreNames.contains("outbox")) {
          db.createObjectStore("outbox", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "k" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function lsGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function lsSet(key: string, value: unknown) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    /* quota full or private mode */
  }
}

export async function getStorageEngine(): Promise<"indexeddb" | "localstorage"> {
  const db = await openDB();
  return db ? "indexeddb" : "localstorage";
}

/** Devices */
export async function saveDeviceSnapshot(snap: DeviceSnapshot): Promise<void> {
  const db = await openDB();
  if (!db) {
    const all = lsGet<Record<string, DeviceSnapshot>>("devices", {});
    all[snap.id] = snap;
    lsSet("devices", all);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("devices", "readwrite");
    tx.objectStore("devices").put(snap);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getRoomDevices(roomId: string): Promise<{ A: DeviceSnapshot | null; B: DeviceSnapshot | null }> {
  const db = await openDB();
  if (!db) {
    const all = lsGet<Record<string, DeviceSnapshot>>("devices", {});
    return {
      A: all[`${roomId}:A`] ?? null,
      B: all[`${roomId}:B`] ?? null,
    };
  }
  return new Promise((resolve) => {
    const tx = db.transaction("devices", "readonly");
    const store = tx.objectStore("devices");
    const reqA = store.get(`${roomId}:A`);
    const reqB = store.get(`${roomId}:B`);
    tx.oncomplete = () => {
      resolve({
        A: (reqA.result as DeviceSnapshot | undefined) ?? null,
        B: (reqB.result as DeviceSnapshot | undefined) ?? null,
      });
    };
    tx.onerror = () => resolve({ A: null, B: null });
  });
}

/** Breadcrumb History */
export async function appendHistory(point: Omit<HistoryPoint, "id">): Promise<void> {
  const db = await openDB();
  if (!db) {
    const all = lsGet<Record<string, HistoryPoint[]>>("history", {});
    const arr = [...(all[point.key] ?? []), point].slice(-MAX_HISTORY_PER_DEVICE);
    all[point.key] = arr;
    lsSet("history", all);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("history", "readwrite");
    const store = tx.objectStore("history");
    store.add(point);
    const idx = store.index("by_key");
    const req = idx.getAll(point.key);
    req.onsuccess = () => {
      const list = req.result as HistoryPoint[];
      if (list.length > MAX_HISTORY_PER_DEVICE) {
        const overflow = list.slice(0, list.length - MAX_HISTORY_PER_DEVICE);
        overflow.forEach((p) => {
          if (p.id != null) store.delete(p.id);
        });
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getRoomHistory(roomId: string): Promise<{ A: HistoryPoint[]; B: HistoryPoint[] }> {
  const keyA = `${roomId}:A`;
  const keyB = `${roomId}:B`;
  const db = await openDB();
  if (!db) {
    const all = lsGet<Record<string, HistoryPoint[]>>("history", {});
    return { A: all[keyA] ?? [], B: all[keyB] ?? [] };
  }
  return new Promise((resolve) => {
    const tx = db.transaction("history", "readonly");
    const idx = tx.objectStore("history").index("by_key");
    const rA = idx.getAll(keyA);
    const rB = idx.getAll(keyB);
    tx.oncomplete = () => {
      const sort = (arr: HistoryPoint[]) => arr.sort((a, b) => a.timestamp - b.timestamp);
      resolve({
        A: sort((rA.result as HistoryPoint[]) ?? []),
        B: sort((rB.result as HistoryPoint[]) ?? []),
      });
    };
    tx.onerror = () => resolve({ A: [], B: [] });
  });
}

export async function clearRoomHistory(roomId: string, role?: DeviceRole): Promise<void> {
  const keys = role ? [`${roomId}:${role}`] : [`${roomId}:A`, `${roomId}:B`];
  const db = await openDB();
  if (!db) {
    const all = lsGet<Record<string, HistoryPoint[]>>("history", {});
    keys.forEach((k) => delete all[k]);
    lsSet("history", all);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("history", "readwrite");
    const store = tx.objectStore("history");
    const idx = store.index("by_key");
    keys.forEach((k) => {
      const req = idx.getAllKeys(k);
      req.onsuccess = () => {
        (req.result ?? []).forEach((pk) => store.delete(pk));
      };
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/** SOS Outbox Queue */
export async function saveOutboxItem(item: OutboxItem): Promise<void> {
  const db = await openDB();
  if (!db) {
    const list = lsGet<OutboxItem[]>("outbox", []);
    const idx = list.findIndex((i) => i.id === item.id);
    if (idx >= 0) list[idx] = item;
    else list.unshift(item);
    lsSet("outbox", list.slice(0, 60));
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("outbox", "readwrite");
    tx.objectStore("outbox").put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getOutboxItems(): Promise<OutboxItem[]> {
  const db = await openDB();
  if (!db) {
    return lsGet<OutboxItem[]>("outbox", []).sort((a, b) => b.createdAt - a.createdAt);
  }
  return new Promise((resolve) => {
    const tx = db.transaction("outbox", "readonly");
    const req = tx.objectStore("outbox").getAll();
    tx.oncomplete = () => {
      const items = (req.result as OutboxItem[]) ?? [];
      resolve(items.sort((a, b) => b.createdAt - a.createdAt));
    };
    tx.onerror = () => resolve([]);
  });
}

export async function deleteOutboxItem(id: string): Promise<void> {
  const db = await openDB();
  if (!db) {
    lsSet(
      "outbox",
      lsGet<OutboxItem[]>("outbox", []).filter((i) => i.id !== id),
    );
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("outbox", "readwrite");
    tx.objectStore("outbox").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/** Checklists & Meta */
export async function getChecklistState(): Promise<ChecklistState> {
  const db = await openDB();
  if (!db) return lsGet<ChecklistState>("checklist", {});
  return new Promise((resolve) => {
    const tx = db.transaction("meta", "readonly");
    const req = tx.objectStore("meta").get("checklist");
    tx.oncomplete = () => resolve(((req.result as { v?: ChecklistState } | undefined)?.v) ?? {});
    tx.onerror = () => resolve({});
  });
}

export async function saveChecklistState(state: ChecklistState): Promise<void> {
  const db = await openDB();
  if (!db) {
    lsSet("checklist", state);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ k: "checklist", v: state });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const db = await openDB();
  if (!db) return lsGet<T>(`meta:${key}`, fallback);
  return new Promise((resolve) => {
    const tx = db.transaction("meta", "readonly");
    const req = tx.objectStore("meta").get(key);
    tx.oncomplete = () => resolve(((req.result as { v?: T } | undefined)?.v) ?? fallback);
    tx.onerror = () => resolve(fallback);
  });
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await openDB();
  if (!db) {
    lsSet(`meta:${key}`, value);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ k: key, v: value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

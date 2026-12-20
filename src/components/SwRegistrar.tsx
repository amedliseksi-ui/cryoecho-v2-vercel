"use client";

import { useEffect, useState } from "react";

export function SwRegistrar({ onStatus }: { onStatus?: (ready: boolean) => void }) {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    let active = true;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => {
        if (active) onStatus?.(true);
      })
      .catch(() => {
        if (active) onStatus?.(false);
      });
    return () => {
      active = false;
    };
  }, [onStatus]);

  return null;
}

export function OfflineBadge() {
  const [swReady, setSwReady] = useState(false);

  return (
    <>
      <SwRegistrar onStatus={setSwReady} />
      <span
        className="chip"
        title="App shell cached for offline use via Service Worker"
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: swReady ? "var(--pine)" : "var(--muted)" }}
        />
        {swReady ? "PWA Ready" : "Shell Loading"}
      </span>
    </>
  );
}

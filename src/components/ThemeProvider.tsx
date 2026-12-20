"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ThemeMode } from "@/types/cryoecho";

const PREF_KEY = "cryoecho-v2:prefs";

type Prefs = {
  theme: ThemeMode;
  snowfall: boolean;
  batterySaver: boolean;
  demoStorm: boolean;
};

type ThemeCtx = Prefs & {
  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  setSnowfall: (v: boolean) => void;
  setBatterySaver: (v: boolean) => void;
  setDemoStorm: (v: boolean) => void;
};

const Ctx = createContext<ThemeCtx | null>(null);

const DEFAULT_PREFS: Prefs = {
  theme: "night",
  snowfall: true,
  batterySaver: false,
  demoStorm: false,
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(PREF_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<Prefs>;
          setPrefs((prev) => ({
            theme: parsed.theme === "snow" ? "snow" : parsed.theme === "night" ? "night" : prev.theme,
            snowfall: typeof parsed.snowfall === "boolean" ? parsed.snowfall : prev.snowfall,
            batterySaver: typeof parsed.batterySaver === "boolean" ? parsed.batterySaver : prev.batterySaver,
            demoStorm: false, // always start clear on fresh load
          }));
        }
      } catch {
        /* ignore */
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", prefs.theme);
    document.documentElement.setAttribute("data-saver", prefs.batterySaver ? "true" : "false");
    try {
      localStorage.setItem(
        PREF_KEY,
        JSON.stringify({
          theme: prefs.theme,
          snowfall: prefs.snowfall,
          batterySaver: prefs.batterySaver,
        }),
      );
    } catch {
      /* ignore */
    }
  }, [prefs]);

  const setTheme = useCallback((theme: ThemeMode) => setPrefs((p) => ({ ...p, theme })), []);
  const toggleTheme = useCallback(
    () => setPrefs((p) => ({ ...p, theme: p.theme === "night" ? "snow" : "night" })),
    [],
  );
  const setSnowfall = useCallback((snowfall: boolean) => setPrefs((p) => ({ ...p, snowfall })), []);
  const setBatterySaver = useCallback(
    (batterySaver: boolean) => setPrefs((p) => ({ ...p, batterySaver })),
    [],
  );
  const setDemoStorm = useCallback((demoStorm: boolean) => setPrefs((p) => ({ ...p, demoStorm })), []);

  const value = useMemo(
    () => ({ ...prefs, setTheme, toggleTheme, setSnowfall, setBatterySaver, setDemoStorm }),
    [prefs, setTheme, toggleTheme, setSnowfall, setBatterySaver, setDemoStorm],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

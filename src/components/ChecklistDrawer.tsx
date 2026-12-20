"use client";

import { useEffect, useState } from "react";
import { Car, Check, Flame, RotateCcw, Snowflake, Thermometer, Zap } from "lucide-react";
import { CHECKLIST_GROUPS } from "@/lib/knowledgeBase";
import { getChecklistState, saveChecklistState } from "@/lib/db";
import type { ChecklistGroup, ChecklistState } from "@/types/cryoecho";

const ICONS: Record<ChecklistGroup["id"], typeof Car> = {
  hypo: Thermometer,
  frost: Snowflake,
  vehicle: Car,
  power: Zap,
  holiday: Flame,
};

export default function ChecklistDrawer() {
  const [done, setDone] = useState<ChecklistState>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    getChecklistState().then((state) => {
      if (active) {
        setDone(state);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const toggle = (id: string) => {
    setDone((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (loaded) void saveChecklistState(next);
      return next;
    });
  };

  const reset = () => {
    setDone({});
    void saveChecklistState({});
  };

  const total = CHECKLIST_GROUPS.reduce((s, g) => s + g.items.length, 0);
  const completed = CHECKLIST_GROUPS.reduce((s, g) => s + g.items.filter((i) => done[i.id]).length, 0);
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="space-y-5">
      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[200px] flex-1 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="panel-title">Winter Readiness Checklists</h2>
            <span className="font-mono text-xs text-[var(--accent)]">
              {completed}/{total} ({pct}%)
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-deep)]">
            <div
              className="h-full rounded-full bg-[var(--pine)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <button type="button" className="btn !text-xs" onClick={reset} disabled={completed === 0}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset All
        </button>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {CHECKLIST_GROUPS.map((g) => {
          const Icon = ICONS[g.id];
          const count = g.items.filter((i) => done[i.id]).length;
          return (
            <section key={g.id} className="panel space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-2.5">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--ink)]">
                    <Icon className="h-4 w-4 text-[var(--pine)]" />
                    {g.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">{g.summary}</p>
                </div>
                <span className="chip font-mono">
                  {count}/{g.items.length}
                </span>
              </div>

              <ul className="space-y-1">
                {g.items.map((item) => {
                  const on = !!done[item.id];
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggle(item.id)}
                        className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-raised)]"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            on
                              ? "border-[var(--pine)] bg-[var(--pine-soft)] text-[var(--pine)]"
                              : "border-[var(--line-strong)]"
                          }`}
                        >
                          {on && <Check className="h-3 w-3" />}
                        </span>
                        <span className={on ? "text-[var(--muted-faint)] line-through" : "text-[var(--ink)]"}>
                          {item.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

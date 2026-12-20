"use client";

import { useTheme } from "@/components/ThemeProvider";

// Deterministic snowflake positions — zero Math.random() so SSR & client always match cleanly
const FLAKES = [
  { left: 4, size: 3, dur: 16, delay: -2, op: 0.42 },
  { left: 11, size: 2, dur: 21, delay: -8, op: 0.28 },
  { left: 18, size: 4, dur: 18, delay: -5, op: 0.35 },
  { left: 26, size: 2.5, dur: 24, delay: -12, op: 0.3 },
  { left: 33, size: 3.5, dur: 17, delay: -3, op: 0.38 },
  { left: 41, size: 2, dur: 22, delay: -15, op: 0.25 },
  { left: 49, size: 3, dur: 19, delay: -7, op: 0.36 },
  { left: 57, size: 4, dur: 23, delay: -11, op: 0.32 },
  { left: 64, size: 2.5, dur: 16, delay: -4, op: 0.35 },
  { left: 72, size: 3, dur: 20, delay: -9, op: 0.4 },
  { left: 79, size: 2, dur: 25, delay: -14, op: 0.26 },
  { left: 86, size: 3.5, dur: 17, delay: -6, op: 0.34 },
  { left: 93, size: 2.5, dur: 22, delay: -1, op: 0.3 },
  { left: 97, size: 3, dur: 19, delay: -10, op: 0.32 },
];

export default function Snowfall() {
  const { snowfall, batterySaver, theme } = useTheme();
  if (!snowfall || batterySaver) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snow-flake"
          style={{
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            opacity: theme === "snow" ? f.op * 0.65 : f.op,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            backgroundColor: theme === "snow" ? "#6c8ea6" : "#e7f1f7",
          }}
        />
      ))}
    </div>
  );
}

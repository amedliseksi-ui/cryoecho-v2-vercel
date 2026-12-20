# CryoEcho v2 — Winterfest Emergency Companion

Built for **Hackstead: Winterfest** (Theme: *Winter Emergency Services*).  
CryoEcho v2 is an offline-first Next.js web application focused on realistic winter emergency readiness: dual-device last-known GPS pairing, map tracking with breadcrumb trails, an offline local database & survival Q&A engine, local Web Audio sound cues, scannable QR handoff, and an SOS Outbox queue.

## Key Features

1. **Dual-Device Pairing & Last-Known Location Sync**
   - Pair two devices (or open two browser tabs on the same Room ID, e.g. `CRYO-482`) using `BroadcastChannel` for instant live sync plus IndexedDB persistence.
   - Tracks Device A (Field) and Device B (Companion) coordinates, accuracy, battery level (when exposed by browser), timestamp, and live **stale-signal age indicators** (e.g. `4m ago — weak/no signal`).
   - Includes a 1-click **Simulate Partner** update and **Demo Storm / Weak Signal** toggle so judges can test degraded conditions immediately.

2. **Interactive Map Tracking & Breadcrumb Trail**
   - Client-side Web Mercator map with drag-to-pan, zoom controls, fit-both view, distance/bearing calculation (Haversine), accuracy rings, scale bar, and persisted breadcrumb trails for both devices.
   - Optionally loads OpenStreetMap tiles when online and automatically falls back to a **crisp offline vector topographic radar** when offline or in Demo Storm mode (zero broken images).

3. **Offline Local Database & Survival Q&A**
   - IndexedDB (`cryoecho-v2`) with transparent `localStorage` fallback storing paired devices, breadcrumb history, SOS Outbox queue, and winter readiness checklists.
   - Local Q&A scoring engine with synonym expansion and zero network calls covering **hypothermia, frostbite, carbon monoxide, stranded vehicles, heating/power outages, and holiday/cabin safety**, plus Web Speech Synthesis read-aloud.

4. **Honest Sound Cues & Dispatch Controls**
   - Web Audio API cues strictly labeled as **local/nearby audible alerts** (3-blast alpine distress whistle beacon, confirmation chime, incoming ping alert) — *not* cellular or satellite radio transmission.
   - Quick `tel:` (112 / 911) and pre-filled `sms:` links, copy/share card, **real offline-generated ISO/IEC 18004 QR code** compact handoff payload + import, and an **Offline SOS Outbox queue** that retries automatically on reconnect.

5. **Winterfest UI & PWA Readiness**
   - Toggle between **Daily Snow** (daylight ice-slate) and **Winterfest Night** (deep slate command center with pine-evergreen and amber accents).
   - Toggleable lightweight CSS snowfall and a **Reduced Motion / Battery Saver** switch.
   - Web App Manifest (`src/app/manifest.ts`) + Service Worker (`public/sw.js`) for offline app-shell caching.

## Honest Technical Boundaries

- **No remote backend or cellular/satellite radio:** Two-tab live sync uses `BroadcastChannel` inside the same browser origin; cross-device transfer without internet uses the scannable QR / compact payload copy-import flow.
- **Sound cues are strictly local:** The Web Audio whistle beacon and chimes are for nearby human-ear alerting and UI confirmation, not long-range data transmission.
- **Outbox relay is simulated locally:** When connectivity resumes, queued dispatches are marked `Relayed (local)` as a client-side demonstration.
- **First-aid guidance is educational:** Always prioritize contacting official emergency services (`112` / `911`) in a real emergency.

## Architecture

```text
src/
├── app/
│   ├── globals.css          # Daily Snow + Winterfest Night themes & CSS snowfall
│   ├── icon.svg             # Winterfest alpine beacon icon
│   ├── layout.tsx           # Metadata, viewport, ThemeProvider, Snowfall
│   ├── manifest.ts          # PWA web app manifest
│   └── page.tsx             # Unified CryoEcho v2 Command Deck
├── components/
│   ├── ChecklistDrawer.tsx  # IndexedDB-persisted winter checklists
│   ├── DispatchPanel.tsx    # Local sound cues, tel/sms, QR handoff, Outbox
│   ├── KnowledgeQA.tsx      # Instant offline Q&A UI + TTS read-aloud
│   ├── Logo.tsx             # Winterfest beacon emblem & wordmark
│   ├── PairingPanel.tsx     # Dual-device Room ID pairing & stale indicators
│   ├── Snowfall.tsx         # Deterministic CSS snowfall overlay
│   ├── SwRegistrar.tsx      # Service Worker registration + PWA badge
│   ├── ThemeProvider.tsx    # Dual theme, snowfall, battery saver, demo storm
│   └── TrackerMap.tsx       # Interactive map + offline vector radar fallback
├── lib/
│   ├── db.ts                # IndexedDB + localStorage fallback wrapper
│   ├── geo.ts               # Haversine, bearing, signal age, Web Mercator math
│   ├── knowledgeBase.ts     # Curated Winter Emergency KB + checklists
│   ├── qaEngine.ts          # Local weighted scoring Q&A engine
│   ├── qr.ts                # Pure-TS ISO/IEC 18004 QR matrix generator (v1–v6)
│   ├── sound.ts             # Web Audio API local sound cue bank
│   ├── speech.ts            # Web Speech Synthesis read-aloud helper
│   ├── sync.ts              # BroadcastChannel sync + compact payload codec
│   └── weather.ts           # NWS wind-chill formula + Open-Meteo cache
└── types/
    └── cryoecho.ts          # Shared TypeScript definitions
public/
├── icon-maskable.svg        # Maskable PWA icon
└── sw.js                    # Offline-first shell Service Worker
```

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To test live dual-device sync, click **Open 2nd Tab (B)** in the Pairing panel.

## Vercel Deployment

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project into Vercel with the default Next.js preset (`next build`).
3. No environment variables or database setup are required — everything runs client-side with optional Open-Meteo weather and OpenStreetMap tiles.

## AI Usage Disclosure (Devpost)

This project was developed with AI coding assistance (for architecture scaffolding, TypeScript modules including the offline QR encoder, Q&A scoring engine, dual-theme CSS, and UI refinement). All technical claims, emergency guidance scope, and interactive demo behaviors were scoped honestly to realistic browser capabilities, and the app was verified via ESLint, TypeScript type-checking, Next.js production build, and local route smoke tests.

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CryoEcho v2 — Winter Emergency Companion",
    short_name: "CryoEcho",
    description:
      "Offline-first winter emergency companion: dual-device GPS pairing, map tracking & breadcrumbs, offline survival Q&A, sound cues, and SOS outbox.",
    start_url: "/",
    display: "standalone",
    background_color: "#0d141c",
    theme_color: "#0d141c",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}

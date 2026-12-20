import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import Snowfall from "@/components/Snowfall";

export const metadata: Metadata = {
  title: "CryoEcho v2 · Winterfest Emergency Companion",
  description:
    "Offline-first winter emergency web app for Hackstead: Winterfest. Dual-device GPS pairing, map tracking & breadcrumb trail, offline Q&A knowledge base, local sound cues, QR handoff, and SOS outbox.",
  applicationName: "CryoEcho v2",
};

export const viewport: Viewport = {
  themeColor: "#0d141c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="night" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <Snowfall />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

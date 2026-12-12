import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Instrument_Serif,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });
const display = Bricolage_Grotesque({ variable: "--font-display-face", subsets: ["latin"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], display: "swap" });
// Italic accent word in headlines (Manoj style).
const script = Instrument_Serif({
  variable: "--font-script-face",
  subsets: ["latin"],
  weight: "400",
  style: "italic",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "MediFlow AI — Emergencies first. Everyone in flow.", template: "%s · MediFlow AI" },
  description:
    "MediFlow AI is a hospital outpatient (OPD) operations platform: discovery, simulated booking, check-in, advisory triage, consultation and prescriptions. Demo environment with synthetic data.",
  // Demo build: keep it out of search engines until it goes live.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0c5f59",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${jakarta.variable} ${display.variable} ${mono.variable} ${script.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg"
        >
          Skip to content
        </a>
        <DemoBanner />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

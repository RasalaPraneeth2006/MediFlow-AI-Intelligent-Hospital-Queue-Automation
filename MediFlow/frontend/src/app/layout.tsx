import type { Metadata, Viewport } from "next";
import {
  Instrument_Serif,
  Inter,
  JetBrains_Mono,
  Noto_Sans_Devanagari,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
} from "next/font/google";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { ToastProvider } from "@/components/ui/Toast";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], display: "swap" });
const notoTelugu = Noto_Sans_Telugu({ variable: "--font-noto-te", subsets: ["telugu"], weight: ["400", "500", "600", "700"], display: "swap" });
const notoDeva = Noto_Sans_Devanagari({ variable: "--font-noto-hi", subsets: ["devanagari"], weight: ["400", "500", "600", "700"], display: "swap" });
const notoTamil = Noto_Sans_Tamil({ variable: "--font-noto-ta", subsets: ["tamil"], weight: ["400", "500", "600", "700"], display: "swap" });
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
    <html
      lang="en-IN"
      className={`${inter.variable} ${mono.variable} ${script.variable} ${notoTelugu.variable} ${notoDeva.variable} ${notoTamil.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg"
        >
          Skip to content
        </a>
        <I18nProvider>
          <DemoBanner />
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/contexts/AppProviders";
import { SkipLink } from "@/components/layout/SkipLink";
import { RouteAnnouncer } from "@/components/a11y/RouteAnnouncer";
import { Navigation } from "@/components/layout/Navigation";
import { ParticleBackground } from "@/components/layout/ParticleBackground";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "EchoWalk Pro — Gujarat Navigator",
  description:
    "EchoWalk Pro is a premium GPS-integrated navigation and safety platform for the visually impaired, optimized for Gujarat. Real-time object detection, turn-by-turn voice guidance, and spatial audio.",
  keywords: [
    "EchoWalk Pro",
    "Gujarat Navigator",
    "accessibility",
    "vision assistant",
    "AI navigation",
    "assistive technology",
    "Gujarat",
    "Ahmedabad",
    "object detection",
    "spatial audio",
  ],
  authors: [{ name: "EchoWalk Pro" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="default"
      className={inter.variable}
    >
      <body>
        <AppProviders>
          <SkipLink />
          <RouteAnnouncer />
          <ParticleBackground />
          <Navigation />
          <main id="main-content" tabIndex={-1}>
            {children}
          </main>
        </AppProviders>
      </body>
    </html>
  );
}

"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { PageTransition, PageSection } from "@/components/layout/PageTransition";
import { useNavigation } from "@/contexts/NavigationContext";
import {
  Navigation as NavIcon,
  ScanEye,
  Clock,
  ShieldAlert,
  ChevronRight,
  MapPin,
  Sparkles,
} from "lucide-react";

export default function Home() {
  const [hasGreeted, setHasGreeted] = useState(false);
  const { recentTrips, startNavigation } = useNavigation();

  // Welcome TTS — Male, Soft, Helping Voice
  const triggerWelcome = useCallback(() => {
    if (hasGreeted) return;
    setHasGreeted(true);

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      setTimeout(() => {
        const utterance = new SpeechSynthesisUtterance(
          "Welcome to EchoWalk Pro. I am your Gujarat Navigator. Let's explore your world together."
        );
        utterance.pitch = 0.9;
        utterance.rate = 0.95;
        utterance.volume = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const maleVoice =
          voices.find((v) => v.name.includes("Google UK English Male")) ||
          voices.find((v) => v.name.includes("Microsoft Ravi")) ||
          voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
          voices.find((v) => v.lang.startsWith("en")) ||
          voices[0];
        if (maleVoice) utterance.voice = maleVoice;

        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      }, 300);
    }
  }, [hasGreeted]);

  // Listen for first interaction
  useEffect(() => {
    const handler = () => triggerWelcome();
    document.addEventListener("click", handler, { once: true });
    document.addEventListener("keydown", handler, { once: true });
    document.addEventListener("touchstart", handler, { once: true });
    return () => {
      document.removeEventListener("click", handler);
      document.removeEventListener("keydown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [triggerWelcome]);

  const actionCards = [
    {
      href: "/navigate",
      label: "Smart Navigator",
      desc: "GPS turn-by-turn voice guidance across Gujarat",
      icon: NavIcon,
      gradient: "linear-gradient(135deg, #FF4500 0%, #FF6B2C 100%)",
    },
    {
      href: "/scanner",
      label: "Voice Scan",
      desc: "Real-time spatial awareness with priority audio",
      icon: ScanEye,
      gradient: "linear-gradient(135deg, #6366F1 0%, #818CF8 100%)",
    },
    {
      href: "/history",
      label: "My History",
      desc: "Past analyses, locations, and transcripts",
      icon: Clock,
      gradient: "linear-gradient(135deg, #10B981 0%, #34D399 100%)",
    },
    {
      href: "/contact",
      label: "Emergency Help",
      desc: "Voice-powered assistance and emergency support",
      icon: ShieldAlert,
      gradient: "linear-gradient(135deg, #F43F5E 0%, #FB7185 100%)",
    },
  ];

  const lastFiveTrips = recentTrips.slice(0, 5);

  return (
    <PageTransition>
      <div className="page-container-hero">
        {/* ═══════ Hero Section ═══════ */}
        <PageSection>
          <section className="ew-hero-pro" aria-labelledby="hero-title">
            <div className="ew-hero-badge" aria-hidden="true">
              <Sparkles size={14} />
              Gujarat Navigator
            </div>

            <h1 id="hero-title" className="ew-hero-pro-title">
              <span className="ew-gradient-pro">EchoWalk</span>
              <span className="ew-hero-pro-sub">Pro</span>
            </h1>

            <p className="ew-hero-pro-tagline">
              Next-Generation Assistive Mobility Platform. Seamlessly unifying real-time computer vision and localized spatial telemetry to provide safe, autonomous navigation for the visually impaired across Gujarat.
            </p>

            <Link href="/navigate" className="ew-hero-cta">
              <NavIcon size={20} />
              Start Your Journey
            </Link>
          </section>
        </PageSection>

        {/* ═══════ Action Cards Grid ═══════ */}
        <PageSection>
          <section aria-label="Quick actions">
            <div className="ew-action-grid-pro">
              {actionCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href}
                    href={card.href}
                    className="ew-action-card-pro"
                    aria-label={`${card.label}: ${card.desc}`}
                  >
                    <div
                      className="ew-action-card-pro-icon"
                      style={{ background: card.gradient }}
                      aria-hidden="true"
                    >
                      <Icon size={26} color="#fff" />
                    </div>
                    <div className="ew-action-card-pro-content">
                      <span className="ew-action-card-pro-label">{card.label}</span>
                      <span className="ew-action-card-pro-desc">{card.desc}</span>
                    </div>
                    <ChevronRight size={20} className="ew-action-card-pro-arrow" />
                  </Link>
                );
              })}
            </div>
          </section>
        </PageSection>

        {/* ═══════ Recent Trips / Quick Access ═══════ */}
        {lastFiveTrips.length > 0 && (
          <PageSection>
            <section aria-label="Recent trips">
              <h2 className="ew-section-label">Quick Access</h2>
              <div className="ew-recent-trips">
                {lastFiveTrips.map((trip) => (
                  <button
                    key={trip.id}
                    className="ew-recent-trip-card"
                    onClick={() => startNavigation(trip.destination)}
                    aria-label={`Navigate to ${trip.destination}`}
                  >
                    <MapPin size={16} className="ew-recent-trip-icon" />
                    <span className="ew-recent-trip-name">{trip.destination}</span>
                    <ChevronRight size={16} className="ew-recent-trip-arrow" />
                  </button>
                ))}
              </div>
            </section>
          </PageSection>
        )}

        {/* ═══════ How It Works ═══════ */}
        <PageSection>
          <section aria-label="Getting started">
            <div className="glass-card-pro">
              <h2 className="ew-section-title-accent">How it works</h2>
              <ol className="ew-steps-list">
                <li>
                  Say <strong>&quot;Navigate to Ashram Road&quot;</strong> or tap Smart Navigator
                </li>
                <li>
                  Get <strong>turn-by-turn voice guidance</strong> optimized for Gujarat
                </li>
                <li>
                  Open <strong>Voice Scan</strong> for real-time obstacle detection
                </li>
                <li>
                  The Guardian scanner runs <strong>concurrently</strong> — alerts interrupt if obstacles are near
                </li>
              </ol>
            </div>
          </section>
        </PageSection>
      </div>
    </PageTransition>
  );
}

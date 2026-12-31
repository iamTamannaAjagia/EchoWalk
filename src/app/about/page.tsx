"use client";

import { useCallback } from "react";
import { PageTransition, PageSection } from "@/components/layout/PageTransition";
import {
  Eye,
  Mic,
  Video,
  Shield,
  Volume2,
} from "lucide-react";

// Simple-language descriptions for voice readout
const VOICE_DESCRIPTIONS: Record<string, string> = {
  "Smart Vision Navigation": "Smart Vision Navigation provides real-time spatial layout monitoring to ensure you can navigate complex environments safely.",
  "Voice-First Assistance": "Voice-First Assistance features a direct prompt audible engine that guides you turn by turn.",
  "Environmental Scan Feed": "The Environmental Scan Feed provides resilient fallback camera tracking to continuously monitor your surroundings.",
  "Active Guardian Safeguards": "Active Guardian Safeguards include SOS registration data linking to instantly connect you with help in emergencies."
};

function getMaleVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.name.includes("Google UK English Male")) ||
    voices.find((v) => v.name.includes("Microsoft Ravi")) ||
    voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
    voices.find((v) => v.lang.startsWith("en")) ||
    voices[0] || null
  );
}

export default function AboutPage() {
  const speakDescription = useCallback((title: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const text = VOICE_DESCRIPTIONS[title] || title;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = 0.9;
    utterance.rate = 0.95;
    utterance.volume = 1.0;
    const voice = getMaleVoice();
    if (voice) utterance.voice = voice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  const featureModules = [
    {
      title: "Smart Vision Navigation",
      desc: "Real-time spatial layout monitoring.",
      icon: Eye,
    },
    {
      title: "Voice-First Assistance",
      desc: "Direct prompt audible engine.",
      icon: Mic,
    },
    {
      title: "Environmental Scan Feed",
      desc: "Resilient fallback camera tracking.",
      icon: Video,
    },
    {
      title: "Active Guardian Safeguards",
      desc: "SOS registration data linking.",
      icon: Shield,
    }
  ];

  return (
    <PageTransition>
      <div className="page-container">
        <PageSection>
          <div className="ew-about-hero">
            <h1>
              EchoWalk Pro <span style={{ color: "var(--accent)" }}>Features</span>
            </h1>
            <p>
              EchoWalk Pro is a premium AI-powered navigation and safety platform designed to empower your mobility. 
              Explore our core capabilities below by clicking on any element to hear its purpose.
            </p>
          </div>
        </PageSection>

        <PageSection>
          <div className="ew-mission-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "24px" }}>
            {featureModules.map((module) => {
              const ModuleIcon = module.icon;
              return (
                <div 
                  key={module.title} 
                  className="ew-mission-card glass-card"
                  style={{ display: "flex", flexDirection: "column", gap: "16px", cursor: "pointer" }}
                  onClick={() => speakDescription(module.title)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      speakDescription(module.title);
                    }
                  }}
                  aria-label={`Listen to details about ${module.title}`}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div className="ew-mission-icon" aria-hidden="true">
                        <ModuleIcon size={26} />
                      </div>
                      <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{module.title}</h3>
                    </div>
                    <button
                      className="ew-listen-btn"
                      aria-label={`Listen to description of ${module.title}`}
                      title="Listen"
                      tabIndex={-1} // Prevent double focus since parent is clickable
                      style={{ position: "relative", top: "auto", right: "auto", transform: "none" }}
                    >
                      <Volume2 size={16} />
                    </button>
                  </div>
                  
                  <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.95rem", lineHeight: "1.5" }}>
                    {module.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </PageSection>
      </div>
    </PageTransition>
  );
}

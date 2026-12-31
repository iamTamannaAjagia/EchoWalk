"use client";

import { useAccessibility } from "@/contexts/AccessibilityContext";
import { useSpeech } from "@/contexts/SpeechContext";
import { A11yTheme } from "@/types/accessibility";
import { Toggle } from "@/components/ui/Toggle";
import { Slider } from "@/components/ui/Slider";
import { useState } from "react";

export default function SettingsPage() {
  const { theme, setTheme, isHighContrast } = useAccessibility();
  const { state: speechState, setRate, setPitch } = useSpeech();

  // Privacy mode (local state for now; syncs with backend on Day 4)
  const [privacyMode, setPrivacyMode] = useState(false);

  const themeOptions = [
    {
      value: A11yTheme.DEFAULT,
      label: "Default Dark",
      swatchBg: "#0F0F13",
      swatchBorder: "#818CF8",
    },
    {
      value: A11yTheme.HIGH_CONTRAST_YELLOW,
      label: "High Contrast — Yellow",
      swatchBg: "#000000",
      swatchBorder: "#FFFF00",
    },
    {
      value: A11yTheme.HIGH_CONTRAST_GREEN,
      label: "High Contrast — Green",
      swatchBg: "#000000",
      swatchBorder: "#00FF00",
    },
  ];

  return (
    <div className="page-container">
      <header className="page-header">
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">
          Customize accessibility, speech, and privacy
        </p>
      </header>

      {/* ─── Display Theme ───────────────────────────────── */}
      <section className="settings-section" aria-labelledby="theme-heading">
        <h2 id="theme-heading" className="settings-section-title">
          Display
        </h2>
        <div
          className="theme-options"
          role="radiogroup"
          aria-label="Color theme"
        >
          {themeOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={theme === opt.value}
              className={`theme-option ${theme === opt.value ? "theme-option-active" : ""}`}
              onClick={() => setTheme(opt.value)}
            >
              <span
                className="theme-swatch"
                style={{
                  background: opt.swatchBg,
                  borderColor: opt.swatchBorder,
                }}
                aria-hidden="true"
              />
              {opt.label}
            </button>
          ))}
        </div>
        {isHighContrast && (
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-muted)",
              marginTop: "4px",
            }}
            role="status"
          >
            High contrast mode active — WCAG AAA compliant (7:1+ contrast ratio)
          </p>
        )}
      </section>

      {/* ─── Speech ──────────────────────────────────────── */}
      <section className="settings-section" aria-labelledby="speech-heading">
        <h2 id="speech-heading" className="settings-section-title">
          Speech
        </h2>
        <div className="settings-card">
          <Slider
            label="Speech Rate"
            value={speechState.rate}
            onChange={setRate}
            min={0.5}
            max={2.0}
            step={0.1}
            valueText={(v) => `${v.toFixed(1)}×`}
            unit="×"
          />
          <Slider
            label="Pitch"
            value={speechState.pitch}
            onChange={setPitch}
            min={0.5}
            max={1.5}
            step={0.1}
            valueText={(v) => `${v.toFixed(1)}`}
          />
        </div>
      </section>

      {/* ─── Privacy ─────────────────────────────────────── */}
      <section className="settings-section" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="settings-section-title">
          Privacy
        </h2>
        <div className="settings-card">
          <Toggle
            label="Privacy Mode"
            description="Delete captured images from the server immediately after AI processing"
            checked={privacyMode}
            onChange={setPrivacyMode}
          />
        </div>
      </section>

      {/* ─── About ───────────────────────────────────────── */}
      <section className="settings-section" aria-labelledby="about-heading">
        <h2 id="about-heading" className="settings-section-title">
          About
        </h2>
        <div className="settings-card">
          <div style={{ padding: "12px 0" }}>
            <p
              style={{
                fontSize: "14px",
                color: "var(--text)",
                margin: "0 0 4px",
                fontWeight: 600,
              }}
            >
              EchoWalk v1.0.0
            </p>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                margin: 0,
              }}
            >
              AI-powered assistive vision platform. Built with Next.js,
              FastAPI, and a commitment to accessibility.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

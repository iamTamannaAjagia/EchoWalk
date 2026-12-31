"use client";

import { useCallback, useRef } from "react";
import { EarconType } from "@/types/speech";
import { useSpeech } from "@/contexts/SpeechContext";

// ─── Feedback Types ────────────────────────────────────────

export type FeedbackType =
  | "success"
  | "error"
  | "navigation"
  | "capture"
  | "processing";

// ─── Haptic Patterns ───────────────────────────────────────
// Success: single short tap (20ms) — quick confirmation
// Error: long-short-long (50-100-50ms) — noticeable alert pattern
// Navigation: single micro-tap (15ms) — subtle page change nudge
// Capture: double tap (20-40-20ms) — camera shutter feel
// Processing: triple pulse (30-60-30-60-30ms) — "working" rhythm

const HAPTIC_PATTERNS: Record<FeedbackType, number | number[]> = {
  success: 20,
  error: [50, 100, 50],
  navigation: 15,
  capture: [20, 40, 20],
  processing: [30, 60, 30, 60, 30],
};

// ─── Earcon Mapping ────────────────────────────────────────

const EARCON_MAP: Record<FeedbackType, EarconType> = {
  success: EarconType.SUCCESS,
  error: EarconType.ERROR,
  navigation: EarconType.NAVIGATION,
  capture: EarconType.CAPTURE,
  processing: EarconType.PROCESSING,
};

/**
 * useFeedback — Multimodal feedback hook (Audio + Haptics)
 *
 * Provides sub-300ms latency feedback through two simultaneous channels:
 * 1. Audio: Web Audio API oscillator tones (earcons) — zero network dependency
 * 2. Haptics: navigator.vibrate() patterns — with safe feature detection
 *
 * Usage:
 * ```tsx
 * const { trigger, blip, thud } = useFeedback();
 * trigger("success");  // plays high-pitched blip + short vibration
 * trigger("error");    // plays low-freq thud + long vibration pattern
 * blip();              // shorthand for success
 * thud();              // shorthand for error
 * ```
 */
export function useFeedback() {
  const { playEarcon, vibrate } = useSpeech();
  const lastTriggerRef = useRef<number>(0);

  /**
   * Trigger multimodal feedback (audio + haptic simultaneously).
   * Debounced: ignores triggers within 80ms of each other to prevent
   * rapid-fire feedback during fast Tab navigation.
   */
  const trigger = useCallback(
    (type: FeedbackType) => {
      const now = Date.now();
      // Debounce: skip if triggered within 80ms
      if (now - lastTriggerRef.current < 80) return;
      lastTriggerRef.current = now;

      // Audio: Web Audio API earcon (sub-50ms latency)
      playEarcon(EARCON_MAP[type]);

      // Haptic: Vibration API (with safe feature check for iOS/desktop)
      vibrate(HAPTIC_PATTERNS[type]);
    },
    [playEarcon, vibrate]
  );

  /**
   * Blip — High-pitched "ping" for success/forward actions.
   * Audio: 880Hz + 1100Hz sine wave, 50ms each
   * Haptic: Single 20ms pulse
   */
  const blip = useCallback(() => trigger("success"), [trigger]);

  /**
   * Thud — Low-frequency "buzz" for errors/warnings.
   * Audio: 180Hz sawtooth wave, 300ms
   * Haptic: 50ms-pause-50ms pattern
   */
  const thud = useCallback(() => trigger("error"), [trigger]);

  /**
   * Navigate — Subtle click for page transitions.
   * Audio: 880Hz sine, 40ms
   * Haptic: Single 15ms micro-pulse
   */
  const navigate = useCallback(() => trigger("navigation"), [trigger]);

  /**
   * Capture — Shutter sound for camera actions.
   * Audio: 1000Hz→800Hz square wave
   * Haptic: Double-tap 20-40-20ms
   */
  const capture = useCallback(() => trigger("capture"), [trigger]);

  return {
    trigger,
    blip,
    thud,
    navigate,
    capture,
  };
}

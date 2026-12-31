"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import type { SpeechOptions, SpeechState } from "@/types/speech";
import { EarconType } from "@/types/speech";

// ─── Earcon Frequency Map (Web Audio API) ──────────────────
// Sub-50ms latency tones — zero network dependency

const EARCON_CONFIGS: Record<
  EarconType,
  { frequencies: number[]; durations: number[]; type: OscillatorType }
> = {
  [EarconType.SUCCESS]: {
    frequencies: [880, 1100],
    durations: [50, 50],
    type: "sine",
  },
  [EarconType.ERROR]: {
    frequencies: [180],
    durations: [300],
    type: "sawtooth",
  },
  [EarconType.PROCESSING]: {
    frequencies: [440, 550, 440],
    durations: [150, 150, 150],
    type: "sine",
  },
  [EarconType.NAVIGATION]: {
    frequencies: [880],
    durations: [40],
    type: "sine",
  },
  [EarconType.CAPTURE]: {
    frequencies: [1000, 800],
    durations: [40, 60],
    type: "square",
  },
  [EarconType.CONNECTED]: {
    frequencies: [330, 440, 550],
    durations: [80, 80, 120],
    type: "sine",
  },
  [EarconType.DISCONNECTED]: {
    frequencies: [550, 440, 330],
    durations: [80, 80, 120],
    type: "sine",
  },
  [EarconType.HAZARD_WARNING]: {
    frequencies: [800, 1200, 800, 1200],
    durations: [60, 60, 60, 60],
    type: "square",
  },
  [EarconType.THINKING]: {
    frequencies: [440, 520],
    durations: [200, 200],
    type: "sine",
  },
};

// ─── Context Shape ─────────────────────────────────────────

interface SpeechContextValue {
  /**
   * Speak text using the Web Speech API.
   * ALWAYS cancels any in-progress speech first to prevent audio clutter.
   * If interrupt is explicitly false, queues instead of cancelling.
   */
  speak: (text: string, options?: SpeechOptions) => void;
  /** Cancel all current and queued speech immediately */
  cancel: () => void;
  /** Play an earcon (abstract sound) using Web Audio API — sub-50ms latency. Optional pan from -1 (left) to 1 (right). */
  playEarcon: (type: EarconType, pan?: number) => void;
  /**
   * Trigger haptic feedback (vibration).
   * Checks `if ('vibrate' in navigator)` — silently degrades on iOS/desktop.
   */
  vibrate: (pattern: number | number[]) => void;
  /** Current speech engine state */
  state: SpeechState;
  /** Update speech rate (clamped 0.5 – 2.0) */
  setRate: (rate: number) => void;
  /** Update pitch (clamped 0.5 – 1.5) */
  setPitch: (pitch: number) => void;
  /** Set the selected TTS voice by name */
  setVoice: (voiceName: string) => void;
}

const SpeechContext = createContext<SpeechContextValue | null>(null);

// ─── Storage Keys ──────────────────────────────────────────

const STORAGE_KEY_RATE = "echowalk-speech-rate";
const STORAGE_KEY_PITCH = "echowalk-speech-pitch";
const STORAGE_KEY_VOICE = "echowalk-speech-voice";

// ─── Provider ──────────────────────────────────────────────

interface SpeechProviderProps {
  children: ReactNode;
}

export function SpeechProvider({ children }: SpeechProviderProps) {
  const [state, setState] = useState<SpeechState>({
    isSpeaking: false,
    isListening: false,
    queueLength: 0,
    availableVoices: [],
    selectedVoice: null,
    rate: 0.95,
    pitch: 0.9,
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  // Track current utterance for precise cancellation
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // ── Load persisted preferences ───────────────────────────
  useEffect(() => {
    if (typeof window === "undefined") return;

    synthRef.current = window.speechSynthesis;

    // Restore saved preferences
    try {
      const savedRate = localStorage.getItem(STORAGE_KEY_RATE);
      const savedPitch = localStorage.getItem(STORAGE_KEY_PITCH);
      if (savedRate) {
        setState((s) => ({ ...s, rate: parseFloat(savedRate) }));
      }
      if (savedPitch) {
        setState((s) => ({ ...s, pitch: parseFloat(savedPitch) }));
      }
    } catch {
      // localStorage not available
    }

    const loadVoices = () => {
      const voices = synthRef.current?.getVoices() ?? [];
      setState((s) => {
        // Try to restore saved voice
        let selectedVoice = s.selectedVoice;
        if (!selectedVoice) {
          try {
            const savedVoiceName = localStorage.getItem(STORAGE_KEY_VOICE);
            if (savedVoiceName) {
              selectedVoice =
                voices.find((v) => v.name === savedVoiceName) ?? null;
            }
          } catch {
            // ignore
          }
        }
        if (!selectedVoice) {
          // Prefer male voice: Google UK English Male > Microsoft Ravi > any male > any English
          selectedVoice =
            voices.find((v) => v.name.includes("Google UK English Male")) ??
            voices.find((v) => v.name.includes("Microsoft Ravi")) ??
            voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ??
            voices.find((v) => v.lang.startsWith("en")) ?? voices[0] ?? null;
        }
        return { ...s, availableVoices: voices, selectedVoice };
      });
    };

    loadVoices();
    speechSynthesis.addEventListener("voiceschanged", loadVoices);

    return () => {
      speechSynthesis.removeEventListener("voiceschanged", loadVoices);
      // Clean up any ongoing speech on unmount
      synthRef.current?.cancel();
    };
  }, []);

  // ── Lazy-init AudioContext ───────────────────────────────
  const getAudioContext = useCallback((): AudioContext => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  // ═══════════════════════════════════════════════════════════
  // speak() — THE CORE FUNCTION
  //
  // GOLDEN RULE: Always cancel() before speaking to prevent
  // "audio clutter" when users Tab quickly through elements.
  // This ensures sub-300ms latency for new speech.
  // ═══════════════════════════════════════════════════════════
  const speak = useCallback(
    (text: string, options?: SpeechOptions) => {
      if (!synthRef.current || !text.trim()) return;

      // ALWAYS cancel current speech first to avoid overlapping voices.
      // The only exception: if the caller explicitly sets interruptible=false
      // AND priority is "low", we queue instead of interrupting.
      const shouldInterrupt =
        options?.interruptible !== false || options?.priority !== "low";

      if (shouldInterrupt) {
        synthRef.current.cancel();
        currentUtteranceRef.current = null;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = options?.rate ?? state.rate;
      utterance.pitch = options?.pitch ?? state.pitch;
      utterance.volume = options?.volume ?? 1.0;

      // Voice selection
      if (options?.voice) {
        const match = state.availableVoices.find(
          (v) => v.name === options.voice || v.lang === options.voice
        );
        if (match) utterance.voice = match;
      } else if (state.selectedVoice) {
        utterance.voice = state.selectedVoice;
      }

      utterance.onstart = () => {
        currentUtteranceRef.current = utterance;
        setState((s) => ({ ...s, isSpeaking: true }));
        options?.onStart?.();
      };

      utterance.onend = () => {
        currentUtteranceRef.current = null;
        setState((s) => ({
          ...s,
          isSpeaking: false,
          queueLength: Math.max(0, s.queueLength - 1),
        }));
        options?.onEnd?.();
      };

      utterance.onerror = (e) => {
        currentUtteranceRef.current = null;
        // 'interrupted' is expected when we cancel — don't treat as error
        if (e.error !== "interrupted") {
          setState((s) => ({ ...s, isSpeaking: false }));
          options?.onError?.(e.error);
        }
      };

      setState((s) => ({ ...s, queueLength: s.queueLength + 1 }));
      synthRef.current.speak(utterance);
    },
    [state.rate, state.pitch, state.selectedVoice, state.availableVoices]
  );

  // ── cancel() — immediately stop speech ───────────────────
  const cancel = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.cancel();
      currentUtteranceRef.current = null;
      setState((s) => ({ ...s, isSpeaking: false, queueLength: 0 }));
    }
  }, []);

  // ═══════════════════════════════════════════════════════════
  // playEarcon() — Web Audio API tones
  //
  // Zero-latency abstract sounds. Uses OscillatorNode directly
  // (no MP3 loading) for guaranteed sub-50ms playback start.
  // ═══════════════════════════════════════════════════════════
  const playEarcon = useCallback(
    (type: EarconType, pan: number = 0) => {
      try {
        const ctx = getAudioContext();
        const config = EARCON_CONFIGS[type];
        let startTime = ctx.currentTime;

        config.frequencies.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          let terminalNode: AudioNode = gain;

          // Add StereoPannerNode for spatial audio cues
          if (pan !== 0 && ctx.createStereoPanner) {
            const panner = ctx.createStereoPanner();
            panner.pan.value = Math.max(-1, Math.min(1, pan));
            gain.connect(panner);
            terminalNode = panner;
          }

          osc.type = config.type;
          osc.frequency.setValueAtTime(freq, startTime);

          // Tight envelope: 5ms attack, sustain, 10ms release
          const duration = config.durations[i] / 1000;
          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.25, startTime + 0.005);
          gain.gain.setValueAtTime(0.25, startTime + duration - 0.01);
          gain.gain.linearRampToValueAtTime(0, startTime + duration);

          osc.connect(gain);
          terminalNode.connect(ctx.destination);

          osc.start(startTime);
          osc.stop(startTime + duration);

          startTime += duration + 0.015;
        });
      } catch {
        // AudioContext not available (SSR, older browsers)
      }
    },
    [getAudioContext]
  );

  // ── vibrate() — with safe feature detection ──────────────
  const vibrateHaptic = useCallback((pattern: number | number[]) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Vibration API not supported (iOS Safari, some desktops)
      }
    }
  }, []);

  // ── Rate / Pitch / Voice setters with persistence ────────
  const setRate = useCallback((rate: number) => {
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    setState((s) => ({ ...s, rate: clamped }));
    try {
      localStorage.setItem(STORAGE_KEY_RATE, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const setPitch = useCallback((pitch: number) => {
    const clamped = Math.max(0.5, Math.min(1.5, pitch));
    setState((s) => ({ ...s, pitch: clamped }));
    try {
      localStorage.setItem(STORAGE_KEY_PITCH, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const setVoice = useCallback(
    (voiceName: string) => {
      const voice = state.availableVoices.find((v) => v.name === voiceName);
      if (voice) {
        setState((s) => ({ ...s, selectedVoice: voice }));
        try {
          localStorage.setItem(STORAGE_KEY_VOICE, voiceName);
        } catch {
          // ignore
        }
      }
    },
    [state.availableVoices]
  );

  return (
    <SpeechContext.Provider
      value={{
        speak,
        cancel,
        playEarcon,
        vibrate: vibrateHaptic,
        state,
        setRate,
        setPitch,
        setVoice,
      }}
    >
      {children}
    </SpeechContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────

export function useSpeech(): SpeechContextValue {
  const ctx = useContext(SpeechContext);
  if (!ctx) {
    throw new Error("useSpeech must be used within a <SpeechProvider>");
  }
  return ctx;
}

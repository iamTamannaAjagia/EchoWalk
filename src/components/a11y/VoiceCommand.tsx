"use client";

import {
  useEffect,
  useRef,
  useCallback,
  useState,
  type ReactNode,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSpeech } from "@/contexts/SpeechContext";
import { useFeedback } from "@/hooks/useFeedback";

// ─── Types ─────────────────────────────────────────────────

interface VoiceCommandAction {
  /** Patterns to match (case-insensitive). Supports simple wildcards. */
  patterns: string[];
  /** Action to execute when matched */
  handler: () => void;
  /** Description for help/listing */
  description: string;
}

interface VoiceCommandProps {
  /** Whether VoiceCommand is enabled */
  enabled?: boolean;
  /** Debounce interval in ms (prevents accidental triggers from noise) */
  debounceMs?: number;
  /** Minimum confidence to accept a command (0-1) */
  minConfidence?: number;
  /** Custom commands to register alongside the built-in ones */
  customCommands?: VoiceCommandAction[];
  /** Render prop or children */
  children?: ReactNode;
  /** Callback when a command is recognized (even if not matched) */
  onCommand?: (transcript: string, matched: boolean) => void;
  /** Callback on recognition error */
  onError?: (error: string) => void;
}

// ─── SpeechRecognition type (WebKit prefixed) ──────────────

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

type SpeechRecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};

/**
 * VoiceCommand — Background voice command listener
 *
 * Uses the WebkitSpeechRecognition API to listen for commands.
 * Built-in commands:
 *   - "Go to [home/camera/settings/history]" — navigates
 *   - "Read page" / "Describe page" — reads page content via TTS
 *   - "Stop" / "Quiet" / "Cancel" — stops all speech
 *   - "Help" — lists available commands
 *
 * Features:
 *   - Debounced (default 300ms) to prevent noise-triggered commands
 *   - Minimum confidence threshold (default 0.6)
 *   - Auto-restarts on end (continuous listening mode)
 *   - Focus recovery: navigations set focus to main content
 */
export function VoiceCommand({
  enabled = true,
  debounceMs = 300,
  minConfidence = 0.6,
  customCommands = [],
  children,
  onCommand,
  onError,
}: VoiceCommandProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { speak, cancel } = useSpeech();
  const { blip, thud, navigate: hapticNav } = useFeedback();

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastCommandTimeRef = useRef<number>(0);
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isActiveRef = useRef(enabled);

  // Keep ref in sync with prop
  useEffect(() => {
    isActiveRef.current = enabled;
  }, [enabled]);

  // ── Route map ────────────────────────────────────────────
  const routeMap: Record<string, string> = {
    home: "/",
    camera: "/camera",
    settings: "/settings",
    history: "/history",
    preferences: "/settings",
    options: "/settings",
    photos: "/camera",
    capture: "/camera",
    transcripts: "/history",
  };

  // ── Read page content ────────────────────────────────────
  const readPageContent = useCallback(() => {
    const main = document.getElementById("main-content");
    if (main) {
      // Extract meaningful text content, skip hidden/empty elements
      const walker = document.createTreeWalker(
        main,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: (node) => {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            const style = getComputedStyle(parent);
            if (
              style.display === "none" ||
              style.visibility === "hidden" ||
              parent.getAttribute("aria-hidden") === "true"
            ) {
              return NodeFilter.FILTER_REJECT;
            }
            const text = node.textContent?.trim();
            if (!text) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );

      const textParts: string[] = [];
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const text = node.textContent?.trim();
        if (text) textParts.push(text);
      }

      const pageText = textParts.join(". ");
      if (pageText) {
        speak(`Page content: ${pageText}`, { priority: "high" });
      } else {
        speak("This page has no readable content.", { priority: "high" });
      }
    } else {
      speak("Could not find page content.", { priority: "high" });
    }
  }, [speak]);

  // ── List available commands ──────────────────────────────
  const listCommands = useCallback(() => {
    const helpText = [
      "Available voice commands:",
      "Go to Home, Camera, Settings, or History",
      "Read Page, to hear the current page content",
      "Stop, to cancel all speech",
      "Help, to hear this list again",
    ];
    if (customCommands.length > 0) {
      helpText.push(
        ...customCommands.map((c) => c.description)
      );
    }
    speak(helpText.join(". "), { priority: "high" });
  }, [speak, customCommands]);

  // ── Process a command transcript ─────────────────────────
  const processCommand = useCallback(
    (transcript: string): boolean => {
      const lower = transcript.toLowerCase().trim();

      // "Go to [page]"
      const goToMatch = lower.match(
        /(?:go to|navigate to|open|show)\s+(.+)/
      );
      if (goToMatch) {
        const target = goToMatch[1].trim();
        const route = routeMap[target];
        if (route) {
          if (route !== pathname) {
            hapticNav();
            speak(`Navigating to ${target}`, { priority: "high" });
            router.push(route);
            // Focus recovery: after navigation, focus main content
            setTimeout(() => {
              const main = document.getElementById("main-content");
              main?.focus();
            }, 500);
          } else {
            speak(`You are already on the ${target} page`, {
              priority: "normal",
            });
          }
          return true;
        } else {
          thud();
          speak(`Unknown page: ${target}. Say "help" for available commands.`, {
            priority: "high",
          });
          return true;
        }
      }

      // "Read page" / "Describe page"
      if (
        lower.includes("read page") ||
        lower.includes("describe page") ||
        lower.includes("read this") ||
        lower.includes("what's on screen") ||
        lower.includes("describe this")
      ) {
        blip();
        readPageContent();
        return true;
      }

      // "Stop" / "Quiet" / "Cancel"
      if (
        lower === "stop" ||
        lower === "quiet" ||
        lower === "cancel" ||
        lower === "shut up" ||
        lower === "silence"
      ) {
        cancel();
        blip();
        return true;
      }

      // "Help"
      if (lower === "help" || lower === "commands" || lower === "what can i say") {
        blip();
        listCommands();
        return true;
      }

      // Check custom commands
      for (const cmd of customCommands) {
        for (const pattern of cmd.patterns) {
          if (lower.includes(pattern.toLowerCase())) {
            blip();
            cmd.handler();
            return true;
          }
        }
      }

      return false;
    },
    [
      pathname,
      router,
      speak,
      cancel,
      blip,
      thud,
      hapticNav,
      readPageContent,
      listCommands,
      customCommands,
      routeMap,
    ]
  );

  // ── Initialize SpeechRecognition ─────────────────────────
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    // Feature detection
    const SpeechRecognitionAPI =
      (window as unknown as Record<string, unknown>).SpeechRecognition ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      onError?.("Speech recognition not supported in this browser.");
      return;
    }

    const recognition = new (
      SpeechRecognitionAPI as new () => SpeechRecognitionInstance
    )();

    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const now = Date.now();

      // Debounce: skip if too soon after last command
      if (now - lastCommandTimeRef.current < debounceMs) return;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result.isFinal) continue;

        const transcript = result[0].transcript;
        const confidence = result[0].confidence;

        // Skip low-confidence results
        if (confidence < minConfidence) continue;

        lastCommandTimeRef.current = now;
        const matched = processCommand(transcript);
        onCommand?.(transcript, matched);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      // 'no-speech' and 'aborted' are expected during continuous listening
      if (event.error === "no-speech" || event.error === "aborted") return;
      onError?.(event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      // Auto-restart if still enabled (continuous listening)
      if (isActiveRef.current) {
        restartTimeoutRef.current = setTimeout(() => {
          try {
            recognition.start();
          } catch {
            // Already started or other issue
          }
        }, 500);
      }
    };

    recognitionRef.current = recognition;

    // Start listening
    try {
      recognition.start();
    } catch {
      // May already be started
    }

    return () => {
      isActiveRef.current = false;
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current);
      }
      try {
        recognition.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setIsListening(false);
    };
  }, [enabled, debounceMs, minConfidence, processCommand, onCommand, onError]);

  return (
    <>
      {children}
      {/* Visual indicator for developers / sighted users */}
      {isListening && (
        <div
          className="voice-command-indicator"
          role="status"
          aria-live="polite"
          aria-label="Voice commands active"
        >
          <span className="voice-dot" aria-hidden="true" />
        </div>
      )}
    </>
  );
}

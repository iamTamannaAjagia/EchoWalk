// ============================================================
// VisionAssist — Speech, Audio & Haptics Type Contracts
// ============================================================

/** Earcon categories — abstract audio cues for system events */
export enum EarconType {
  /** Two short pulses — successful image capture */
  SUCCESS = "SUCCESS",
  /** Long vibration / low tone — error occurred */
  ERROR = "ERROR",
  /** Pulsing tone — AI is processing */
  PROCESSING = "PROCESSING",
  /** Soft click — page navigation */
  NAVIGATION = "NAVIGATION",
  /** Shutter sound — camera capture */
  CAPTURE = "CAPTURE",
  /** Rising tone — connection established */
  CONNECTED = "CONNECTED",
  /** Falling tone — connection lost */
  DISCONNECTED = "DISCONNECTED",
  /** Urgent alert — hazard/obstacle detected (Day 7) */
  HAZARD_WARNING = "HAZARD_WARNING",
  /** Ticking clock — AI is thinking/loading (Day 7) */
  THINKING = "THINKING",
}

/** Options passed to the speak() function */
export interface SpeechOptions {
  /** Speech rate from 0.1 to 10 (default 1.0) */
  rate?: number;
  /** Speech pitch from 0 to 2 (default 1.0) */
  pitch?: number;
  /** Speech volume from 0 to 1 (default 1.0) */
  volume?: number;
  /** Specific voice to use (by name or lang) */
  voice?: string;
  /** If true, this speech can be interrupted by a new speak() call */
  interruptible?: boolean;
  /** Priority: higher priority speech interrupts lower priority */
  priority?: "low" | "normal" | "high";
  /** Callback when speech starts */
  onStart?: () => void;
  /** Callback when speech ends */
  onEnd?: () => void;
  /** Callback on error */
  onError?: (error: string) => void;
}

/** Vibration pattern definition for haptic feedback */
export interface VibrationPattern {
  /** Pattern name for identification */
  name: string;
  /** Array of durations in ms: [vibrate, pause, vibrate, pause, ...] */
  pattern: number[];
  /** Description of what this pattern signals */
  description: string;
}

/** Pre-defined vibration patterns */
export const VIBRATION_PATTERNS: Record<string, VibrationPattern> = {
  SUCCESS: {
    name: "success",
    pattern: [100, 50, 100], // Two short pulses
    description: "Successful capture",
  },
  ERROR: {
    name: "error",
    pattern: [500], // One long vibration
    description: "Error occurred",
  },
  NAVIGATION: {
    name: "navigation",
    pattern: [50], // Single short pulse
    description: "Page navigation",
  },
  PROCESSING: {
    name: "processing",
    pattern: [100, 100, 100, 100, 100], // Pulsing pattern
    description: "Processing in progress",
  },
};

/** A recognized voice command from the speech recognition engine */
export interface VoiceCommand {
  /** The recognized command text */
  command: string;
  /** Recognition confidence from 0 to 1 */
  confidence: number;
  /** ISO timestamp when the command was recognized */
  timestamp: string;
  /** Whether this command was successfully matched to an action */
  matched: boolean;
  /** The action that was triggered, if matched */
  action?: string;
}

/** Configuration for the voice command listener */
export interface VoiceCommandConfig {
  /** Language for speech recognition */
  language: string;
  /** Debounce interval in ms to prevent accidental triggers */
  debounceMs: number;
  /** Minimum confidence threshold to accept a command */
  minConfidence: number;
  /** Whether to continuously listen */
  continuous: boolean;
  /** List of registered command patterns */
  commands: string[];
}

/** State of the speech engine */
export interface SpeechState {
  /** Whether TTS is currently speaking */
  isSpeaking: boolean;
  /** Whether speech recognition is listening */
  isListening: boolean;
  /** The current speech queue length */
  queueLength: number;
  /** Available TTS voices */
  availableVoices: SpeechSynthesisVoice[];
  /** Currently selected voice */
  selectedVoice: SpeechSynthesisVoice | null;
  /** Current speech rate */
  rate: number;
  /** Current pitch */
  pitch: number;
}

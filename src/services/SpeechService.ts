/**
 * Echowalk — Day 7: Priority Speech Service
 *
 * Orchestrates all audio output with priority-based interrupt logic.
 *
 * Priority Tiers:
 *   P1 (CRITICAL): Hazards — interrupts EVERYTHING immediately
 *   P2 (SOCIAL):   Face names — interrupts INFO, queues behind CRITICAL
 *   P3 (INFO):     General objects — never interrupts
 *
 * Debounce: 30-second silence window per label (client-side double-guard).
 * The backend also debounces, but this catches edge cases with reconnects.
 */

import { spatialAudio } from "./SpatialAudioService";

// ─── Types ─────────────────────────────────────────────────

export enum AudioPriority {
  CRITICAL = 1,
  SOCIAL = 2,
  INFO = 3,
}

export interface AnnouncementPayload {
  label: string;
  text: string;
  x: number; // 0.0 (left) to 1.0 (right)
  priority: AudioPriority;
  haptic: number[];
  interrupt: boolean;
  audioB64?: string; // Pre-synthesized audio from backend
}

// ─── Constants ─────────────────────────────────────────────

const SILENCE_WINDOW_MS = 30_000; // 30 seconds
const SCENE_DESCRIBE_API = "http://localhost:8000/ai/describe";

// ─── Speech Service Singleton ──────────────────────────────

class SpeechServiceImpl {
  /** Tracks last announcement time per label (client-side debounce) */
  private silenceMap = new Map<string, number>();

  /** The priority level of whatever is currently playing */
  private currentPriority: AudioPriority = AudioPriority.INFO;

  /** Whether any audio is currently playing */
  private isPlaying = false;

  /** Queue of pending announcements, sorted by priority */
  private queue: AnnouncementPayload[] = [];

  /** Reference to current SpeechSynthesis utterance for cancellation */
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  /** Whether scene description is loading */
  private _isDescribing = false;

  // ── Public API ─────────────────────────────────────────

  /**
   * Process an announcement from the WebSocket.
   * Applies debounce + priority logic before speaking.
   */
  announce(payload: AnnouncementPayload): void {
    // 1. Client-side debounce check
    if (this.isDebounced(payload.label)) {
      return; // Silently drop
    }

    // 2. Record this announcement in the silence map
    this.silenceMap.set(payload.label, Date.now());

    // 3. Trigger haptic feedback immediately (non-blocking)
    this.triggerHaptic(payload.haptic);

    // 4. Priority-based routing
    if (payload.interrupt || payload.priority === AudioPriority.CRITICAL) {
      // CRITICAL: Kill everything and speak NOW
      this.interruptAll();
      this.playAnnouncement(payload);
    } else if (payload.priority <= this.currentPriority) {
      // Higher or equal priority than what's playing — interrupt
      this.interruptAll();
      this.playAnnouncement(payload);
    } else {
      // Lower priority — queue it
      this.enqueue(payload);
    }
  }

  /**
   * Batch-process announcements from a single WebSocket frame.
   * Already sorted by priority from the backend.
   */
  processAnnouncements(announcements: AnnouncementPayload[]): void {
    if (!announcements || announcements.length === 0) return;

    // The first announcement (highest priority) gets to play
    // Remaining get queued
    for (let i = 0; i < announcements.length; i++) {
      this.announce(announcements[i]);
    }
  }

  /**
   * Request a scene description from the backend.
   * User-triggered only — captures frame and sends to VLM.
   *
   * @param imageB64 - Base64 encoded frame from webcam
   * @param onStart - Called when request starts (play ticking sound)
   * @param onComplete - Called with the description text
   * @param onError - Called on failure
   */
  async describeScene(
    imageB64: string,
    onStart?: () => void,
    onComplete?: (description: string) => void,
    onError?: (error: string) => void
  ): Promise<void> {
    if (this._isDescribing) return; // Prevent double-tap
    this._isDescribing = true;

    try {
      onStart?.();

      // Start ticking loader sound
      spatialAudio.startTickingLoader();

      const response = await fetch(SCENE_DESCRIBE_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: imageB64 }),
      });

      // Stop ticking immediately
      spatialAudio.stopTickingLoader();

      if (!response.ok) {
        throw new Error(`Scene description failed: ${response.status}`);
      }

      const data = await response.json();
      const description = data.description || "Could not describe the scene.";

      // Speak the description at INFO priority (but don't debounce it)
      this.interruptAll();
      this.speakTTS(description, AudioPriority.INFO);

      onComplete?.(description);
    } catch (err: any) {
      spatialAudio.stopTickingLoader();
      const msg = err?.message || "Scene description failed";
      onError?.(msg);

      // Speak the error
      this.speakTTS(`Error: ${msg}`, AudioPriority.INFO);
    } finally {
      this._isDescribing = false;
    }
  }

  /** Whether a scene description request is in-flight */
  get isDescribing(): boolean {
    return this._isDescribing;
  }

  /** Clear all debounce history (e.g., on scene change) */
  resetSilenceMap(): void {
    this.silenceMap.clear();
  }

  /** Kill all audio immediately */
  interruptAll(): void {
    // Cancel Web Speech API
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.currentUtterance = null;

    // Cancel Spatial Audio queue
    spatialAudio.interruptAll();

    // Clear queue
    this.queue = [];
    this.isPlaying = false;
    this.currentPriority = AudioPriority.INFO;
  }

  // ── Private ────────────────────────────────────────────

  private isDebounced(label: string): boolean {
    const lastTime = this.silenceMap.get(label);
    if (!lastTime) return false;
    return Date.now() - lastTime < SILENCE_WINDOW_MS;
  }

  private triggerHaptic(pattern: number[]): void {
    if (
      typeof navigator !== "undefined" &&
      "vibrate" in navigator &&
      pattern.length > 0
    ) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Vibration API not supported
      }
    }
  }

  private enqueue(payload: AnnouncementPayload): void {
    this.queue.push(payload);
    // Sort queue: lower priority number = higher urgency = first
    this.queue.sort((a, b) => a.priority - b.priority);

    // If nothing is playing, start processing
    if (!this.isPlaying) {
      this.processQueue();
    }
  }

  private processQueue(): void {
    if (this.queue.length === 0) {
      this.isPlaying = false;
      this.currentPriority = AudioPriority.INFO;
      return;
    }

    const next = this.queue.shift()!;
    this.playAnnouncement(next);
  }

  private playAnnouncement(payload: AnnouncementPayload): void {
    this.isPlaying = true;
    this.currentPriority = payload.priority;

    if (payload.audioB64) {
      // Use spatial audio service for pre-synthesized audio (panned)
      spatialAudio.init();
      spatialAudio.playOnce(
        payload.audioB64,
        payload.x,
        () => {
          // On complete — process next in queue
          this.isPlaying = false;
          this.currentPriority = AudioPriority.INFO;
          this.processQueue();
        }
      );
    } else {
      // Fallback to Web Speech API TTS
      this.speakTTS(payload.text, payload.priority, () => {
        this.processQueue();
      });
    }
  }

  private speakTTS(
    text: string,
    priority: AudioPriority,
    onEnd?: () => void
  ): void {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      onEnd?.();
      return;
    }

    this.isPlaying = true;
    this.currentPriority = priority;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = priority === AudioPriority.CRITICAL ? 1.1 : 0.95;
    utterance.pitch = priority === AudioPriority.CRITICAL ? 1.0 : 0.9;
    utterance.volume = 1.0;

    // Prefer male soft-helping voice
    const voices = window.speechSynthesis.getVoices();
    const maleVoice =
      voices.find((v) => v.name.includes("Google UK English Male")) ||
      voices.find((v) => v.name.includes("Microsoft Ravi")) ||
      voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
      voices.find((v) => v.lang.startsWith("en"));
    if (maleVoice) {
      utterance.voice = maleVoice;
    }

    utterance.onend = () => {
      this.currentUtterance = null;
      this.isPlaying = false;
      this.currentPriority = AudioPriority.INFO;
      onEnd?.();
    };

    utterance.onerror = (e) => {
      if (e.error !== "interrupted") {
        console.error("SpeechService TTS error:", e.error);
      }
      this.currentUtterance = null;
      this.isPlaying = false;
      this.currentPriority = AudioPriority.INFO;
      onEnd?.();
    };

    this.currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
  }
}

// ─── Export Singleton ──────────────────────────────────────

export const speechService = new SpeechServiceImpl();

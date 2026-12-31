/**
 * Echowalk — Day 7: Spatial Audio Service
 *
 * Upgraded from Day 5 with:
 * - interruptAll(): Force-stop current audio mid-playback
 * - playOnce(): Single spatial playback with completion callback
 * - startTickingLoader() / stopTickingLoader(): Audible "AI thinking" state
 * - Active AudioBufferSourceNode tracking for forceful .stop()
 */

interface SpeakRequest {
  label: string;
  x: number; // 0.0 to 1.0
  audioB64: string;
  priority: number; // 1 (critical), 2 (social), 3 (info)
}

class SpatialAudioService {
  private audioCtx: AudioContext | null = null;
  private queue: SpeakRequest[] = [];
  private isPlaying = false;

  /** Track active source for forceful interruption */
  private activeSource: AudioBufferSourceNode | null = null;

  /** Ticking loader state */
  private tickingInterval: ReturnType<typeof setInterval> | null = null;
  private tickingOscillator: OscillatorNode | null = null;

  // ── Initialization ───────────────────────────────────

  public init() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }

  private ensureContext(): AudioContext {
    this.init();
    if (this.audioCtx?.state === "suspended") {
      this.audioCtx.resume();
    }
    return this.audioCtx!;
  }

  // ── Queue-Based Playback (Legacy) ────────────────────

  public enqueue(req: SpeakRequest) {
    this.queue.push(req);
    this.queue.sort((a, b) => a.priority - b.priority);
    this.processQueue();
  }

  private async processQueue() {
    if (this.isPlaying || this.queue.length === 0) return;
    this.isPlaying = true;

    const req = this.queue.shift();
    if (!req) {
      this.isPlaying = false;
      return;
    }

    const ctx = this.ensureContext();
    await this.playAudioSpatial(req.audioB64, req.x);

    this.isPlaying = false;
    this.processQueue();
  }

  // ── Single Playback with Callback (Day 7) ───────────

  /**
   * Play a single spatial audio clip and call onComplete when done.
   * Used by SpeechService for priority-controlled playback.
   */
  public playOnce(base64: string, x: number, onComplete?: () => void): void {
    const ctx = this.ensureContext();

    this.decodeAndPlay(base64, x, ctx)
      .then(() => onComplete?.())
      .catch((err) => {
        console.error("SpatialAudio playOnce error:", err);
        onComplete?.();
      });
  }

  // ── Interrupt (Day 7) ───────────────────────────────

  /**
   * Force-stop ALL audio immediately.
   * Stops the active AudioBufferSourceNode mid-playback,
   * clears the queue, and resets state.
   */
  public interruptAll(): void {
    // Stop active source node
    if (this.activeSource) {
      try {
        this.activeSource.stop(0);
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }

    // Clear queue
    this.queue = [];
    this.isPlaying = false;

    // Stop ticking if active
    this.stopTickingLoader();
  }

  /** Legacy interrupt method — now delegates to interruptAll */
  public interrupt(req: SpeakRequest) {
    this.interruptAll();
    this.enqueue(req);
  }

  // ── Ticking Loader (Day 7) ──────────────────────────

  /**
   * Start an audible "ticking clock" sound to indicate
   * the AI is processing a scene description.
   * Uses oscillator pulses — zero network dependency.
   */
  public startTickingLoader(): void {
    if (this.tickingInterval) return; // Already ticking

    const ctx = this.ensureContext();
    let toggle = false;

    this.tickingInterval = setInterval(() => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(toggle ? 600 : 800, ctx.currentTime);

        // Very short pulse: 30ms
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 0.005);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.03);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.03);

        toggle = !toggle;
      } catch {
        // AudioContext not available
      }
    }, 400); // Tick every 400ms
  }

  /**
   * Stop the ticking loader sound.
   */
  public stopTickingLoader(): void {
    if (this.tickingInterval) {
      clearInterval(this.tickingInterval);
      this.tickingInterval = null;
    }
    this.tickingOscillator = null;
  }

  // ── Core Audio Engine ───────────────────────────────

  private async playAudioSpatial(base64: string, x: number): Promise<void> {
    if (!this.audioCtx) return;
    return this.decodeAndPlay(base64, x, this.audioCtx);
  }

  private async decodeAndPlay(
    base64: string,
    x: number,
    ctx: AudioContext
  ): Promise<void> {
    return new Promise(async (resolve) => {
      try {
        const binaryString = atob(base64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;

        // Track active source for interruption
        this.activeSource = source;

        // Setup Panner for spatial audio
        const panner = ctx.createPanner();
        panner.panningModel = "equalpower";
        panner.distanceModel = "linear";

        // Map x (0.0 to 1.0) to stereo field (-5 to 5)
        const pannerX = x * 10 - 5;
        panner.positionX.setValueAtTime(pannerX, ctx.currentTime);
        panner.positionY.setValueAtTime(0, ctx.currentTime);
        panner.positionZ.setValueAtTime(1, ctx.currentTime);

        source.connect(panner);
        panner.connect(ctx.destination);

        source.onended = () => {
          this.activeSource = null;
          resolve();
        };

        source.start(0);
      } catch (err) {
        console.error("SpatialAudioService decode/play error:", err);
        this.activeSource = null;
        resolve();
      }
    });
  }
}

export const spatialAudio = new SpatialAudioService();

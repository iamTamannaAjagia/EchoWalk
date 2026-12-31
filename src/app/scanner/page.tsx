"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import Webcam from "react-webcam";
import { useSpeech } from "@/contexts/SpeechContext";
import { useNavigation } from "@/contexts/NavigationContext";
import { spatialAudio } from "@/services/SpatialAudioService";
import {
  speechService,
  AudioPriority,
  type AnnouncementPayload,
} from "@/services/SpeechService";
import { EarconType } from "@/types/speech";
import { PageTransition, PageSection } from "@/components/layout/PageTransition";
import {
  ScanEye,
  Mic,
  Eye,
  Wifi,
  WifiOff,
  Loader2,
  AlertTriangle,
  Navigation as NavIcon,
  MapPin,
  RefreshCw,
  Camera,
  CameraOff,
} from "lucide-react";

// ─── Types for WebSocket messages ───────────────────────────

interface WSDetectionEvent {
  event: "detection";
  objects: Array<{ label: string; x: number; y: number }>;
  announcements: AnnouncementPayload[];
  audio: {
    label: string;
    text: string;
    x: number;
    priority: number;
    audio_b64: string;
  } | null;
}

// ─── Critical labels that trigger haptic + obstacle alert ───
const CRITICAL_LABELS = new Set([
  "car", "truck", "bus", "motorcycle", "bicycle",
  "stairs", "train", "person",
]);

// ─── Obstacle labels that trigger priority interrupt ────────
const OBSTACLE_LABELS = new Set([
  "person", "car", "truck", "bus", "motorcycle",
  "bicycle", "pole", "fire hydrant",
]);

// ─── Auto-Recovery Config ───────────────────────────────────
const MAX_RECOVERY_ATTEMPTS = 5;
const BASE_RECOVERY_DELAY = 2000; // 2 seconds

export default function ScannerPage() {
  const webcamRef = useRef<Webcam>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isDescribing, setIsDescribing] = useState(false);
  const [sceneDescription, setSceneDescription] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "connected" | "disconnected"
  >("disconnected");
  const [detectedObjects, setDetectedObjects] = useState<string[]>([]);
  const [voiceStartEnabled, setVoiceStartEnabled] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);
  const [isRecovering, setIsRecovering] = useState(false);

  const fallbackCanvasRef = useRef<HTMLCanvasElement>(null);
  const wsReconnectCountRef = useRef(0);
  const WS_MAX_RECONNECT = 10;
  const wsReconnectTimerRef = useRef<NodeJS.Timeout | null>(null);

  const { speak, playEarcon, vibrate } = useSpeech();
  const { state: navState } = useNavigation();
  const recognitionRef = useRef<any>(null);
  const recoveryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastObstacleAlertRef = useRef<number>(0);

  // Initialize SpatialAudio on user interaction
  const initAudio = useCallback(() => {
    spatialAudio.init();
  }, []);

  // ── Camera Auto-Recovery ─────────────────────────────────
  const attemptCameraRecovery = useCallback(async () => {
    if (recoveryAttempt >= MAX_RECOVERY_ATTEMPTS) {
      setCameraError("Camera unavailable after multiple attempts. Please check permissions and reload.");
      setIsRecovering(false);
      return;
    }

    setIsRecovering(true);
    const delay = BASE_RECOVERY_DELAY * Math.pow(1.5, recoveryAttempt);

    recoveryTimerRef.current = setTimeout(async () => {
      try {
        // Check if mediaDevices is available
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Camera API not available in this browser.");
        }

        // Request camera access
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });

        // If we got a stream, stop it (Webcam component manages its own)
        stream.getTracks().forEach((track) => track.stop());

        // Success — clear error state
        setCameraError(null);
        setRecoveryAttempt(0);
        setIsRecovering(false);
        speak("Camera recovered successfully.", { priority: "high" });
      } catch (err: any) {
        setRecoveryAttempt((prev) => prev + 1);
        setCameraError(`Recovery attempt ${recoveryAttempt + 1} failed: ${err.message || "Unknown error"}`);
        // Retry with exponential backoff
        attemptCameraRecovery();
      }
    }, delay);
  }, [recoveryAttempt, speak]);

  // Cleanup recovery timer
  useEffect(() => {
    return () => {
      if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
      if (wsReconnectTimerRef.current) clearTimeout(wsReconnectTimerRef.current);
    };
  }, []);

  // ── Webcam Error Handler ─────────────────────────────────
  const handleCameraError = useCallback(
    (err: string | DOMException) => {
      const message = typeof err === "string" ? err : err.message;
      setCameraError(`Camera error: ${message}`);
      playEarcon(EarconType.ERROR);
      speak("Camera error detected. Attempting auto-recovery.", { priority: "high" });
      attemptCameraRecovery();
    },
    [playEarcon, speak, attemptCameraRecovery]
  );

  // ── Priority Obstacle Interrupt (during navigation) ──────
  const checkObstacleInterrupt = useCallback(
    (objects: Array<{ label: string; x: number; y: number }>) => {
      if (!navState.isNavigating) return;

      const now = Date.now();
      // Debounce: don't alert more than once every 5 seconds
      if (now - lastObstacleAlertRef.current < 5000) return;

      const hasObstacle = objects.some((o) =>
        OBSTACLE_LABELS.has(o.label.toLowerCase())
      );

      if (hasObstacle) {
        lastObstacleAlertRef.current = now;

        // INTERRUPT navigation voice with high-priority alert
        window.speechSynthesis?.cancel();
        speechService.interruptAll();

        const utterance = new SpeechSynthesisUtterance(
          "Caution: Obstacle detected ahead."
        );
        utterance.pitch = 1.0;
        utterance.rate = 1.1;
        utterance.volume = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const maleVoice =
          voices.find((v) => v.name.includes("Google UK English Male")) ||
          voices.find((v) => v.name.includes("Microsoft Ravi")) ||
          voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
          voices.find((v) => v.lang.startsWith("en"));
        if (maleVoice) utterance.voice = maleVoice;

        window.speechSynthesis.speak(utterance);

        // Strong haptic
        vibrate([200, 100, 200, 100, 300]);
        playEarcon(EarconType.HAZARD_WARNING);
      }
    },
    [navState.isNavigating, vibrate, playEarcon]
  );

  // ── Voice Start: Listen for "Start" command ──────────────

  useEffect(() => {
    if (!voiceStartEnabled) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* ignore */ }
        recognitionRef.current = null;
      }
      setVoiceListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      speak("Voice commands are not supported in this browser.");
      setVoiceStartEnabled(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onstart = () => setVoiceListening(true);

    recognition.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          const text = event.results[i][0].transcript.trim().toLowerCase();
          if (text.includes("start")) {
            if (!isStreaming) {
              initAudio();
              speechService.resetSilenceMap();
              setIsStreaming(true);
              speak("Streaming started.", { priority: "high" });
            }
          } else if (text.includes("stop") || text.includes("pause")) {
            if (isStreaming) {
              speechService.interruptAll();
              setIsStreaming(false);
              speak("Streaming paused.", { priority: "high" });
            }
          } else if (text.includes("describe")) {
            handleDescribeScene();
          }
        }
      }
    };

    recognition.onerror = () => setVoiceListening(false);

    recognition.onend = () => {
      if (voiceStartEnabled) {
        try { recognition.start(); } catch { /* ignore */ }
      } else {
        setVoiceListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      speak("Voice commands activated. Say Start to begin scanning.", { priority: "high" });
    } catch { /* ignore */ }

    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* ignore */ }
      }
    };
  }, [voiceStartEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── WebSocket Connection ─────────────────────────────────

  const connectWebSocket = useCallback(() => {
    setConnectionStatus("connecting");
    const ws = new WebSocket("ws://localhost:8000/ws/stream");

    ws.onopen = () => {
      setConnectionStatus("connected");
      wsReconnectCountRef.current = 0;
      playEarcon(EarconType.CONNECTED);
    };

    ws.onmessage = (event) => {
      try {
        const data: WSDetectionEvent = JSON.parse(event.data);

        if (data.event === "detection") {
          const labels = data.objects.map((o) => o.label);
          setDetectedObjects(labels);

          // ── Check for obstacle interrupt during navigation ──
          checkObstacleInterrupt(data.objects);

          // ── Process announcements through SpeechService ──
          if (data.announcements && data.announcements.length > 0) {
            const enrichedAnnouncements = data.announcements.map(
              (ann, idx) => ({
                ...ann,
                audioB64: idx === 0 && data.audio ? data.audio.audio_b64 : undefined,
              })
            );
            speechService.processAnnouncements(enrichedAnnouncements);
          }

          // Haptic pulse for critical objects
          if (data.objects && data.objects.length > 0) {
            const hasCritical = data.objects.some((o) =>
              CRITICAL_LABELS.has(o.label.toLowerCase())
            );
            if (hasCritical) {
              vibrate([100, 50, 100, 50, 200]);
            } else {
              const centered = data.objects.find((o) => o.x > 0.4 && o.x < 0.6);
              if (centered) vibrate(30);
            }
          }
        }
      } catch (err) {
        console.error("WS Message Error:", err);
      }
    };

    ws.onclose = () => {
      setConnectionStatus("disconnected");
      playEarcon(EarconType.DISCONNECTED);
      scheduleWsReconnect();
    };

    ws.onerror = () => {
      setConnectionStatus("disconnected");
      scheduleWsReconnect();
    };

    wsRef.current = ws;
  }, [checkObstacleInterrupt, playEarcon, vibrate]);

  const scheduleWsReconnect = useCallback(() => {
    if (wsReconnectCountRef.current < WS_MAX_RECONNECT) {
      const delay = 3000 * Math.pow(1.5, wsReconnectCountRef.current);
      wsReconnectCountRef.current++;
      if (wsReconnectTimerRef.current) clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = setTimeout(() => {
        connectWebSocket();
      }, delay);
    }
  }, [connectWebSocket]);

  useEffect(() => {
    connectWebSocket();
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (wsReconnectTimerRef.current) clearTimeout(wsReconnectTimerRef.current);
    };
  }, [connectWebSocket]);

  // ── Frame Streaming Loop ─────────────────────────────────

  useEffect(() => {
    let animationFrameId: number;
    let lastTime = 0;
    const FPS = 10;
    const interval = 1000 / FPS;

    const sendFrame = (time: number) => {
      animationFrameId = requestAnimationFrame(sendFrame);
      if (!isStreaming) return;
      if (time - lastTime < interval) return;
      lastTime = time;

      const wsOpen = wsRef.current && wsRef.current.readyState === WebSocket.OPEN;

      if (wsOpen) {
        try {
          const imageSrc = webcamRef.current?.getScreenshot();
          if (imageSrc && wsRef.current) {
            wsRef.current.send(imageSrc);
          }
        } catch {
          // Frame capture failed — camera may have dropped
          handleCameraError("Frame capture failed");
        }
      } else {
        // Fallback: draw to local canvas
        const video = webcamRef.current?.video;
        const canvas = fallbackCanvasRef.current;
        if (video && canvas) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
             canvas.width = video.videoWidth;
             canvas.height = video.videoHeight;
             ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          }
        }
      }
    };

    animationFrameId = requestAnimationFrame(sendFrame);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isStreaming, handleCameraError]);

  // ── Toggle Stream ────────────────────────────────────────

  const toggleStream = () => {
    initAudio();
    setIsStreaming(!isStreaming);
    if (!isStreaming) {
      speechService.resetSilenceMap();
      speak("Streaming started.", { priority: "high" });
    } else {
      speechService.interruptAll();
      speak("Streaming paused.", { priority: "high" });
    }
  };

  // ── Describe Scene ───────────────────────────────────────

  const handleDescribeScene = useCallback(async () => {
    if (isDescribing) return;
    initAudio();
    setIsDescribing(true);
    setSceneDescription(null);

    const imageSrc = webcamRef.current?.getScreenshot({ width: 1280, height: 720 });
    if (!imageSrc) {
      speak("Could not capture frame for description.");
      setIsDescribing(false);
      return;
    }

    await speechService.describeScene(
      imageSrc,
      () => speak("Analyzing scene, please wait.", { priority: "high" }),
      (description) => { setSceneDescription(description); setIsDescribing(false); },
      (error) => { setSceneDescription(`Error: ${error}`); setIsDescribing(false); }
    );
  }, [isDescribing, speak, initAudio]);

  // ── Render ───────────────────────────────────────────────

  return (
    <PageTransition>
      <main className="page-container-hero" style={{ textAlign: "center" }}>
        {/* Screen reader live region */}
        <div aria-live="polite" className="sr-only">
          {isStreaming ? "Streaming active. Tracking surroundings." : "Streaming paused."}
          {isDescribing && "Analyzing scene, please wait."}
          {sceneDescription && `Scene description: ${sceneDescription}`}
        </div>

        {/* Header */}
        <PageSection>
          <h1 className="ew-page-title-pro">
            <ScanEye size={28} className="text-accent" />
            EchoWalk <span className="text-accent">Scanner</span>
          </h1>
          <p className="ew-page-subtitle-pro">
            Real-time spatial awareness with priority audio
          </p>
        </PageSection>

        {/* Navigation Overlay — shows current nav step if navigating */}
        {navState.isNavigating && (
          <PageSection>
            <div className="ew-scanner-nav-overlay">
              <NavIcon size={16} className="text-accent" />
              <div className="ew-scanner-nav-info">
                <span className="ew-scanner-nav-dest">
                  <MapPin size={12} /> {navState.destination}
                </span>
                <span className="ew-scanner-nav-step">
                  {navState.steps[navState.currentStepIndex]?.instruction || "Navigating..."}
                </span>
              </div>
            </div>
          </PageSection>
        )}

        {/* Camera Error + Auto-Recovery */}
        {cameraError && (
          <PageSection>
            <div className="ew-camera-error">
              <CameraOff size={20} />
              <span>{cameraError}</span>
              {isRecovering ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <button
                  className="ew-recovery-btn"
                  onClick={() => { setRecoveryAttempt(0); attemptCameraRecovery(); }}
                >
                  <RefreshCw size={14} /> Retry
                </button>
              )}
            </div>
          </PageSection>
        )}

        {/* Voice Start Toggle */}
        <PageSection>
          <button
            className={`ew-voice-start-toggle ${voiceStartEnabled ? "active" : ""}`}
            onClick={() => setVoiceStartEnabled(!voiceStartEnabled)}
            aria-label={voiceStartEnabled ? "Disable voice commands" : "Enable voice commands"}
            aria-pressed={voiceStartEnabled}
          >
            <Mic size={16} />
            {voiceStartEnabled ? (voiceListening ? "Listening..." : "Voice Active") : "Voice Start"}
          </button>
        </PageSection>

        {/* Viewfinder */}
        <PageSection>
          <div
            onClick={toggleStream}
            role="button"
            tabIndex={0}
            aria-label={isStreaming ? "Tap to pause streaming" : "Tap to start streaming"}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleStream(); }
            }}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "640px",
              aspectRatio: "16/9",
              borderRadius: "20px",
              overflow: "hidden",
              border: `3px solid ${isStreaming ? "rgba(52, 211, 153, 0.5)" : "rgba(255,255,255,0.06)"}`,
              boxShadow: isStreaming ? "0 0 40px rgba(52, 211, 153, 0.15)" : "none",
              transition: "all 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
              cursor: "pointer",
              background: "#050507",
              margin: "0 auto",
            }}
          >
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ facingMode: "environment" }}
              onUserMediaError={handleCameraError}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                opacity: isStreaming && connectionStatus === "connected" ? 1 : 0,
                transition: "all 0.5s ease",
                position: "absolute",
                top: 0,
                left: 0,
              }}
            />

            <canvas
              ref={fallbackCanvasRef}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                opacity: isStreaming && connectionStatus !== "connected" ? 1 : 0,
                transition: "opacity 0.5s ease",
                position: "absolute",
                top: 0,
                left: 0,
                pointerEvents: "none",
              }}
            />

            {/* Fallback overlay */}
            {isStreaming && connectionStatus !== "connected" && (
              <div style={{
                position: "absolute",
                bottom: "20px",
                left: "20px",
                right: "20px",
                background: "rgba(239,68,68,0.9)",
                backdropFilter: "blur(8px)",
                padding: "12px 16px",
                borderRadius: "12px",
                border: "1px solid rgba(255,255,255,0.2)",
                fontSize: "14px",
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: "8px",
                color: "#fff",
                boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                zIndex: 10
              }}>
                <AlertTriangle size={20} />
                Local Environment Feed Active — Reconnecting to Backend Inference Stream
              </div>
            )}

            {/* Paused overlay */}
            {!isStreaming && (
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{
                  background: "rgba(10,10,12,0.8)",
                  backdropFilter: "blur(12px)",
                  padding: "14px 28px",
                  borderRadius: "9999px",
                  border: "1px solid rgba(255,255,255,0.06)",
                  fontSize: "16px",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}>
                  <Camera size={18} />
                  {voiceStartEnabled ? 'Say "Start" or tap' : "Tap to stream"}
                </div>
              </div>
            )}

            {/* LIVE indicator */}
            {isStreaming && (
              <div style={{
                position: "absolute", top: "14px", right: "14px",
                display: "flex", alignItems: "center", gap: "6px",
                background: "rgba(10,10,12,0.8)", backdropFilter: "blur(8px)",
                padding: "6px 12px", borderRadius: "9999px",
                border: "1px solid rgba(255,255,255,0.06)",
              }}>
                <div style={{
                  width: "8px", height: "8px", borderRadius: "50%",
                  background: "#22c55e", boxShadow: "0 0 8px rgba(34,197,94,0.8)",
                  animation: "pulse-dot 1.5s infinite",
                }} />
                <span style={{ fontSize: "12px", fontWeight: 800, color: "#4ade80", letterSpacing: "1px" }}>
                  LIVE
                </span>
              </div>
            )}

            {/* Connection badge */}
            <div style={{
              position: "absolute", top: "14px", left: "14px",
              display: "flex", alignItems: "center", gap: "5px",
              background: "rgba(10,10,12,0.8)", backdropFilter: "blur(8px)",
              padding: "6px 10px", borderRadius: "9999px",
              border: "1px solid rgba(255,255,255,0.06)",
              fontSize: "11px", fontWeight: 700,
              color: connectionStatus === "connected" ? "#4ade80" : connectionStatus === "connecting" ? "#facc15" : "#f87171",
            }}>
              {connectionStatus === "connected" ? <Wifi size={12} /> : <WifiOff size={12} />}
              {connectionStatus === "connected" ? "WS" : connectionStatus === "connecting" ? "..." : "OFF"}
            </div>
          </div>
        </PageSection>

        {/* Detected Objects Ticker */}
        {isStreaming && detectedObjects.length > 0 && (
          <div
            role="status"
            aria-label={`Detected: ${detectedObjects.join(", ")}`}
            style={{ display: "flex", gap: "6px", flexWrap: "wrap", justifyContent: "center", maxWidth: "640px", margin: "16px auto 0" }}
          >
            {[...new Set(detectedObjects)].slice(0, 6).map((label, i) => (
              <span
                key={`${label}-${i}`}
                style={{
                  padding: "5px 12px", fontSize: "12px", fontWeight: 700,
                  borderRadius: "9999px",
                  background: "rgba(16,16,22,0.6)", backdropFilter: "blur(8px)",
                  border: `1px solid ${CRITICAL_LABELS.has(label.toLowerCase()) ? "var(--accent)" : "rgba(255,255,255,0.06)"}`,
                  color: CRITICAL_LABELS.has(label.toLowerCase()) ? "var(--accent)" : "var(--text-muted)",
                  textTransform: "capitalize",
                  display: "inline-flex", alignItems: "center", gap: "4px",
                }}
              >
                {CRITICAL_LABELS.has(label.toLowerCase()) && <AlertTriangle size={12} />}
                {label}
              </span>
            ))}
          </div>
        )}

        {/* Describe Scene Button */}
        <PageSection>
          <button
            onClick={handleDescribeScene}
            disabled={isDescribing}
            aria-label={isDescribing ? "Analyzing scene, please wait" : "Describe the scene in detail"}
            aria-busy={isDescribing}
            className="ew-hero-cta"
            style={{
              width: "100%", maxWidth: "640px", marginTop: "20px",
              opacity: isDescribing ? 0.7 : 1,
              cursor: isDescribing ? "wait" : "pointer",
              background: isDescribing ? "rgba(16,16,22,0.6)" : undefined,
            }}
          >
            {isDescribing ? (
              <><Loader2 size={20} className="animate-spin" /> Analyzing scene...</>
            ) : (
              <><Eye size={22} /> Describe Scene</>
            )}
          </button>
        </PageSection>

        {/* Scene Description Result */}
        {sceneDescription && (
          <div
            role="alert" aria-live="assertive"
            style={{
              width: "100%", maxWidth: "640px", margin: "16px auto 0",
              padding: "18px 22px", borderRadius: "20px",
              background: "rgba(16,16,22,0.6)", backdropFilter: "blur(40px)",
              border: "1px solid rgba(255,69,0,0.2)",
              fontSize: "15px", lineHeight: 1.65, color: "var(--text)", textAlign: "left",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: "var(--accent)", marginBottom: "8px" }}>
              Scene Description
            </div>
            {sceneDescription}
          </div>
        )}
      </main>
    </PageTransition>
  );
}

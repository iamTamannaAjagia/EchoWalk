"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";

interface VoiceHelpModalProps {
  onClose: () => void;
}

type VoiceStep = "intro" | "listening-name" | "listening-phone" | "confirmed";

/**
 * EchoWalk — Voice-Driven Help Modal
 *
 * 100% voice-driven interaction:
 * 1. Prompts: "Please speak your name and contact number for assistance."
 * 2. Uses webkitSpeechRecognition to auto-fill Name, then Phone.
 * 3. Confirms: "Thank you, [Name]. I have recorded your details."
 */
export function VoiceHelpModal({ onClose }: VoiceHelpModalProps) {
  const [step, setStep] = useState<VoiceStep>("intro");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const recognitionRef = useRef<any>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  // Soft, humble voice helper
  const speakSoft = useCallback((text: string, onEnd?: () => void) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = 0.9;
    utterance.rate = 0.95;
    utterance.volume = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const maleVoice =
      voices.find((v) => v.name.includes("Google UK English Male")) ||
      voices.find((v) => v.name.includes("Microsoft Ravi")) ||
      voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
      voices.find((v) => v.lang.startsWith("en"));
    if (maleVoice) utterance.voice = maleVoice;

    if (onEnd) utterance.onend = onEnd;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  // Initialize speech recognition
  const startListening = useCallback(
    (onResult: (text: string) => void) => {
      const SpeechRecognition =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;

      if (!SpeechRecognition) {
        // Fallback: no speech recognition available
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event: any) => {
        let finalTranscript = "";
        let interimTranscript = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        setTranscript(finalTranscript || interimTranscript);

        if (finalTranscript) {
          onResult(finalTranscript.trim());
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    },
    []
  );

  // Step 1: Intro — speak the prompt then listen for name
  useEffect(() => {
    if (step === "intro") {
      // Small delay for modal animation
      const timer = setTimeout(() => {
        speakSoft(
          "Please speak your name and contact number for assistance.",
          () => {
            // After speaking, start listening for name
            setStep("listening-name");
          }
        );
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [step, speakSoft]);

  // Step 2: Listen for name
  useEffect(() => {
    if (step === "listening-name") {
      setTranscript("");
      const timer = setTimeout(() => {
        startListening((text) => {
          setName(text);
          setStep("listening-phone");

          // Prompt for phone
          setTimeout(() => {
            speakSoft(`I heard ${text}. Now please speak your contact number.`, () => {
              // Start listening for phone
              setTranscript("");
              startListening((phoneText) => {
                setPhone(phoneText);
                setStep("confirmed");
              });
            });
          }, 300);
        });
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [step, startListening, speakSoft]);

  // Step 4: Confirmation
  useEffect(() => {
    if (step === "confirmed" && name) {
      speakSoft(
        `Thank you, ${name}. I have recorded your details. Someone will assist you soon.`
      );
    }
  }, [step, name, speakSoft]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  // Focus trap
  useEffect(() => {
    modalRef.current?.focus();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      window.speechSynthesis?.cancel();
      onClose();
    }
  };

  return (
    <div className="modal-overlay" onKeyDown={handleKeyDown}>
      <div
        className="modal-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="modal-trap-wrapper">
        <div
          className="modal-panel modal-md"
          ref={modalRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Voice Help Assistant"
        >
          <div className="modal-header">
            <h2 className="modal-title">Voice Assistant</h2>
            <button
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close voice assistant"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="modal-content">
            <div className="ew-voice-modal">
              {/* Mic Icon */}
              <div
                className={`ew-voice-mic ${
                  isListening ? "listening" : ""
                }`}
                aria-hidden="true"
              >
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="23" />
                  <line x1="8" y1="23" x2="16" y2="23" />
                </svg>
              </div>

              {/* Status Text */}
              <p className="ew-voice-prompt" role="status" aria-live="polite">
                {step === "intro" && "Initializing voice assistant..."}
                {step === "listening-name" && "Listening for your name..."}
                {step === "listening-phone" && "Listening for your phone number..."}
                {step === "confirmed" && `Thank you, ${name}!`}
              </p>

              <p className="ew-voice-hint">
                {step === "intro" && "Please wait while I prepare."}
                {step === "listening-name" && "Speak your full name clearly."}
                {step === "listening-phone" && "Speak your contact number."}
                {step === "confirmed" &&
                  "Your details have been recorded. We'll be in touch."}
              </p>

              {/* Live Transcript */}
              {transcript && (step === "listening-name" || step === "listening-phone") && (
                <div
                  style={{
                    padding: "10px 16px",
                    background: "var(--accent-glow)",
                    borderRadius: "var(--radius)",
                    fontSize: "15px",
                    fontWeight: 600,
                    color: "var(--accent)",
                    marginBottom: "16px",
                  }}
                  aria-live="polite"
                >
                  &ldquo;{transcript}&rdquo;
                </div>
              )}

              {/* Captured Fields */}
              {(name || phone) && (
                <div className="ew-voice-fields">
                  {name && (
                    <div className="ew-voice-field">
                      <span className="ew-voice-field-label">Name</span>
                      <span className="ew-voice-field-value">{name}</span>
                    </div>
                  )}
                  {phone && (
                    <div className="ew-voice-field">
                      <span className="ew-voice-field-label">Phone</span>
                      <span className="ew-voice-field-value">{phone}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Done Button */}
              {step === "confirmed" && (
                <button
                  className="btn btn-primary btn-lg btn-full"
                  style={{ marginTop: "24px" }}
                  onClick={onClose}
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

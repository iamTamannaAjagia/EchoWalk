"use client";

import React, { useState, useCallback } from "react";
import { PageTransition, PageSection } from "@/components/layout/PageTransition";
import { VoiceHelpModal } from "./VoiceHelpModal";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);

  const [emergencyData, setEmergencyData] = useState({
    name: "",
    phone: "",
    relation: "Parent",
  });
  const [emergencyStatus, setEmergencyStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");


  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      // Save to db.json via API
      try {
        await fetch("/api/data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "contact", ...formData }),
        });
      } catch {
        // Silent fail — still show success UI
      }

      setSubmitted(true);

      // Voice confirmation — male soft-helping voice
      if ("speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(
          `Thank you ${formData.name || ""}. Your message has been received. We will get back to you soon.`
        );
        utterance.pitch = 0.9;
        utterance.rate = 0.95;

        const voices = window.speechSynthesis.getVoices();
        const maleVoice =
          voices.find((v) => v.name.includes("Google UK English Male")) ||
          voices.find((v) => v.name.includes("Microsoft Ravi")) ||
          voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
          voices.find((v) => v.lang.startsWith("en"));
        if (maleVoice) utterance.voice = maleVoice;

        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      }
    },
    [formData]
  );

  const handleEmergencyChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setEmergencyData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const playEmergencyVoice = (message: string) => {
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.pitch = 0.9;
      utterance.rate = 0.95;

      const voices = window.speechSynthesis.getVoices();
      const maleVoice =
        voices.find((v) => v.name.includes("Google UK English Male")) ||
        voices.find((v) => v.name.includes("Microsoft Ravi")) ||
        voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
        voices.find((v) => v.lang.startsWith("en"));
      if (maleVoice) utterance.voice = maleVoice;

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleEmergencySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmergencyStatus("submitting");
    
    if (!navigator.geolocation) {
      setEmergencyStatus("error");
      playEmergencyVoice("Error: Geolocation is not supported by your browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const payload = {
          ...emergencyData,
          user_location: {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          },
        };

        try {
          const res = await fetch("http://localhost:8000/api/emergency/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

          if (!res.ok) throw new Error("Failed to register");

          setEmergencyStatus("success");
          playEmergencyVoice("Emergency Contact Saved. Alert broadcasted successfully.");
          setEmergencyData({ name: "", phone: "", relation: "Parent" });
          
          setTimeout(() => setEmergencyStatus("idle"), 5000);
        } catch (err) {
          setEmergencyStatus("error");
          playEmergencyVoice("Failed to save emergency contact. Please try again.");
        }
      },
      (error) => {
        setEmergencyStatus("error");
        playEmergencyVoice("Error: Could not retrieve your location. Please check permissions.");
      }
    );
  };

  return (
    <PageTransition>
      <div className="page-container">
        <PageSection>
          <header className="page-header">
            <h1 className="page-title">Get Assistance</h1>
            <p className="page-subtitle">
              Need help? Use the form below or tap the Help button for
              voice-powered assistance.
            </p>
          </header>
        </PageSection>

        {/* Help Button — Opens Voice Modal */}
        <PageSection>
          <button
            id="help-button"
            onClick={() => setShowVoiceModal(true)}
            className="btn btn-primary btn-lg btn-full"
            style={{
              marginBottom: "28px",
              fontSize: "18px",
              gap: "12px",
              borderRadius: "var(--radius-xl)",
              background:
                "linear-gradient(135deg, var(--accent) 0%, var(--accent-secondary) 100%)",
              boxShadow: "0 4px 24px var(--accent-glow)",
            }}
            aria-label="Open voice-powered help assistant"
          >
            <svg
              width="24"
              height="24"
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
            Help — Voice Assistant
          </button>
        </PageSection>

        {/* Emergency Guardian Section */}
        <PageSection>
          <div className="glass-card" style={{ marginBottom: "28px", border: "1px solid rgba(239, 68, 68, 0.3)" }}>
            <h2 style={{ color: "var(--accent)", marginBottom: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Emergency Guardian
            </h2>
            <p style={{ color: "var(--text-muted)", marginBottom: "20px" }}>
              Register an emergency contact. On submission, your live location will be securely broadcasted.
            </p>
            <form onSubmit={handleEmergencySubmit} aria-label="Emergency Guardian form">
              <div className="ew-form-group">
                <label htmlFor="emergency-name" className="ew-form-label">Contact Name</label>
                <input
                  id="emergency-name"
                  name="name"
                  type="text"
                  className="ew-form-input"
                  value={emergencyData.name}
                  onChange={handleEmergencyChange}
                  placeholder="Guardian Name"
                  required
                />
              </div>
              <div className="ew-form-group">
                <label htmlFor="emergency-phone" className="ew-form-label">Contact Phone</label>
                <input
                  id="emergency-phone"
                  name="phone"
                  type="tel"
                  className="ew-form-input"
                  value={emergencyData.phone}
                  onChange={handleEmergencyChange}
                  placeholder="+1 (555) 000-0000"
                  required
                />
              </div>
              <div className="ew-form-group">
                <label htmlFor="emergency-relation" className="ew-form-label">Relation</label>
                <select
                  id="emergency-relation"
                  name="relation"
                  className="ew-form-input"
                  value={emergencyData.relation}
                  onChange={handleEmergencyChange}
                  style={{ appearance: "auto" }}
                  required
                >
                  <option value="Parent">Parent</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Friend">Friend</option>
                  <option value="Caretaker">Caretaker</option>
                </select>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg btn-full"
                disabled={emergencyStatus === "submitting"}
                style={{ 
                  marginTop: "16px",
                  background: emergencyStatus === "success" ? "var(--success)" : "rgba(239, 68, 68, 0.9)",
                  boxShadow: emergencyStatus === "success" ? "none" : "0 4px 24px rgba(239, 68, 68, 0.3)"
                }}
              >
                {emergencyStatus === "submitting" ? "Registering & Broadcasting..." :
                 emergencyStatus === "success" ? "Alert Broadcasted Successfully!" :
                 "Register & Send Alert"}
              </button>
              {emergencyStatus === "error" && (
                <p style={{ color: "var(--danger)", marginTop: "12px", fontSize: "14px", textAlign: "center" }}>
                  Registration failed. Please check permissions and try again.
                </p>
              )}
            </form>
          </div>
        </PageSection>

        {/* Contact Form */}
        {submitted ? (
          <PageSection>
            <div
              className="glass-card"
              style={{ textAlign: "center", padding: "48px 28px" }}
              role="status"
            >
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  margin: "0 auto 20px",
                  borderRadius: "50%",
                  background: "rgba(52, 211, 153, 0.15)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--success)",
                }}
              >
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <h2
                style={{
                  fontSize: "22px",
                  fontWeight: 800,
                  margin: "0 0 8px",
                }}
              >
                Message Sent!
              </h2>
              <p style={{ color: "var(--text-muted)", margin: 0 }}>
                We&apos;ll be in touch soon. Thank you for reaching out.
              </p>
              <button
                className="btn btn-secondary btn-md"
                style={{ marginTop: "24px" }}
                onClick={() => {
                  setSubmitted(false);
                  setFormData({ name: "", email: "", phone: "", message: "" });
                }}
              >
                Send Another Message
              </button>
            </div>
          </PageSection>
        ) : (
          <PageSection>
            <div className="glass-card">
              <form
                onSubmit={handleSubmit}
                className="ew-contact-form"
                aria-label="Contact form"
              >
                <div className="ew-form-group">
                  <label htmlFor="contact-name" className="ew-form-label">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    className="ew-form-input"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Enter your name"
                    required
                    autoComplete="name"
                  />
                </div>

                <div className="ew-form-group">
                  <label htmlFor="contact-email" className="ew-form-label">
                    Email
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    className="ew-form-input"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="your@email.com"
                    required
                    autoComplete="email"
                  />
                </div>

                <div className="ew-form-group">
                  <label htmlFor="contact-phone" className="ew-form-label">
                    Phone Number
                  </label>
                  <input
                    id="contact-phone"
                    name="phone"
                    type="tel"
                    className="ew-form-input"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+1 (555) 000-0000"
                    autoComplete="tel"
                  />
                </div>

                <div className="ew-form-group">
                  <label htmlFor="contact-message" className="ew-form-label">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    name="message"
                    className="ew-form-textarea"
                    value={formData.message}
                    onChange={handleChange}
                    placeholder="How can we help you?"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-lg btn-full"
                  style={{ marginTop: "8px" }}
                >
                  Send Message
                </button>
              </form>
            </div>
          </PageSection>
        )}

        {/* Voice Help Modal */}
        {showVoiceModal && (
          <VoiceHelpModal onClose={() => setShowVoiceModal(false)} />
        )}
      </div>
    </PageTransition>
  );
}

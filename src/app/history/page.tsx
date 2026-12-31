"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { PageTransition, PageSection } from "@/components/layout/PageTransition";
import {
  Clock,
  MapPin,
  Navigation as NavIcon,
  FileText,
  Eye,
  Trash2,
  Volume2,
} from "lucide-react";

interface LocationEntry {
  id: string;
  destination: string;
  timestamp: string;
}

interface ContactEntry {
  id: string;
  name: string;
  email: string;
  message: string;
  timestamp: string;
}

interface DbData {
  contacts: ContactEntry[];
  recentLocations: LocationEntry[];
}

function formatRelativeTime(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function getMaleVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.name.includes("Google UK English Male")) ||
    voices.find((v) => v.name.includes("Microsoft Ravi")) ||
    voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
    voices.find((v) => v.lang.startsWith("en")) ||
    voices[0] || null
  );
}

export default function HistoryPage() {
  const [data, setData] = useState<DbData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"locations" | "contacts">("locations");
  const router = useRouter();

  // Fetch real data from /api/data
  useEffect(() => {
    fetch("/api/data")
      .then((r) => r.json())
      .then((d: DbData) => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // Restart route → navigate page
  const handleRestartRoute = useCallback((destination: string) => {
    // Speak confirmation
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(`Starting navigation to ${destination}`);
      utterance.pitch = 0.9;
      utterance.rate = 0.95;
      const voice = getMaleVoice();
      if (voice) utterance.voice = voice;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
    router.push(`/navigate?dest=${encodeURIComponent(destination)}`);
  }, [router]);

  // Speak a location name
  const speakItem = useCallback((text: string) => {
    if (!("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = 0.9;
    utterance.rate = 0.95;
    const voice = getMaleVoice();
    if (voice) utterance.voice = voice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  const locations = data?.recentLocations || [];
  const contacts = data?.contacts || [];

  // Also load localStorage trips as fallback
  const [localTrips, setLocalTrips] = useState<LocationEntry[]>([]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("echowalk-recent-trips");
      if (saved) setLocalTrips(JSON.parse(saved));
    } catch { /* ignore */ }
  }, []);

  const allLocations = locations.length > 0 ? locations : localTrips;

  return (
    <PageTransition>
      <div className="page-container">
        <PageSection>
          <header className="page-header">
            <h1 className="ew-page-title-pro" style={{ justifyContent: "flex-start" }}>
              <Clock size={28} className="text-accent" />
              My History
            </h1>
            <p className="ew-page-subtitle-pro" style={{ textAlign: "left" }}>
              Your recent destinations, analyses, and contacts
            </p>
          </header>
        </PageSection>

        {/* Tabs */}
        <PageSection>
          <div className="ew-tabs">
            <button
              className={`ew-tab ${tab === "locations" ? "ew-tab-active" : ""}`}
              onClick={() => setTab("locations")}
            >
              <MapPin size={16} /> Locations ({allLocations.length})
            </button>
            <button
              className={`ew-tab ${tab === "contacts" ? "ew-tab-active" : ""}`}
              onClick={() => setTab("contacts")}
            >
              <FileText size={16} /> Messages ({contacts.length})
            </button>
          </div>
        </PageSection>

        {loading ? (
          <PageSection>
            <div className="empty-state" role="status">
              <p style={{ color: "var(--text-muted)" }}>Loading history...</p>
            </div>
          </PageSection>
        ) : tab === "locations" ? (
          /* ═══════ Locations Tab ═══════ */
          allLocations.length === 0 ? (
            <PageSection>
              <div className="empty-state" role="status">
                <div className="empty-state-icon" aria-hidden="true">
                  <MapPin size={48} />
                </div>
                <h2 className="empty-state-title">No locations yet</h2>
                <p className="empty-state-desc">
                  Navigate somewhere to start building your history.
                </p>
              </div>
            </PageSection>
          ) : (
            <PageSection>
              <div className="ew-history-list" role="list" aria-label="Recent locations">
                {allLocations.map((loc) => (
                  <article
                    key={loc.id}
                    className="ew-history-card"
                    role="listitem"
                    tabIndex={0}
                    aria-label={`${loc.destination}, ${formatRelativeTime(loc.timestamp)}`}
                  >
                    <div className="ew-history-card-icon">
                      <MapPin size={20} />
                    </div>
                    <div className="ew-history-card-content">
                      <p className="ew-history-card-title">{loc.destination}</p>
                      <p className="ew-history-card-time">{formatRelativeTime(loc.timestamp)}</p>
                    </div>
                    <div className="ew-history-card-actions">
                      <button
                        className="ew-history-action-btn"
                        onClick={() => speakItem(loc.destination)}
                        aria-label={`Listen: ${loc.destination}`}
                        title="Listen"
                      >
                        <Volume2 size={14} />
                      </button>
                      <button
                        className="ew-history-restart-btn"
                        onClick={() => handleRestartRoute(loc.destination)}
                        aria-label={`Navigate to ${loc.destination}`}
                        title="Restart Route"
                      >
                        <NavIcon size={14} />
                        Go
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </PageSection>
          )
        ) : (
          /* ═══════ Contacts Tab ═══════ */
          contacts.length === 0 ? (
            <PageSection>
              <div className="empty-state" role="status">
                <div className="empty-state-icon" aria-hidden="true">
                  <FileText size={48} />
                </div>
                <h2 className="empty-state-title">No messages yet</h2>
                <p className="empty-state-desc">
                  Submit a contact form to see it here.
                </p>
              </div>
            </PageSection>
          ) : (
            <PageSection>
              <div className="ew-history-list" role="list" aria-label="Contact messages">
                {contacts.map((c) => (
                  <article key={c.id} className="ew-history-card" role="listitem" tabIndex={0}>
                    <div className="ew-history-card-icon" style={{ background: "rgba(99,102,241,0.15)", color: "#818CF8" }}>
                      <FileText size={20} />
                    </div>
                    <div className="ew-history-card-content">
                      <p className="ew-history-card-title">{c.name || "Anonymous"}</p>
                      <p className="ew-history-card-time">
                        {c.email} · {formatRelativeTime(c.timestamp)}
                      </p>
                      {c.message && (
                        <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: "6px 0 0", lineHeight: 1.4 }}>
                          {c.message.length > 100 ? c.message.slice(0, 100) + "…" : c.message}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </PageSection>
          )
        )}
      </div>
    </PageTransition>
  );
}

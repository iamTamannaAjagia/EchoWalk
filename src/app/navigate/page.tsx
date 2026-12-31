"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { PageTransition, PageSection } from "@/components/layout/PageTransition";
import { useNavigation } from "@/contexts/NavigationContext";
import { haversineDistance, formatDistance } from "@/lib/haversine";
import {
  Search,
  Navigation as NavIcon,
  MapPin,
  StopCircle,
  Compass,
  Route,
} from "lucide-react";

// Rajkot landmarks exact mapping
const RAJKOT_LANDMARKS: Record<string, { lat: number; lng: number }> = {
  "Rajkot Station": { lat: 22.3129, lng: 70.7951 },
  "Yagnik Road": { lat: 22.2982, lng: 70.8033 },
  "Kalawad Road": { lat: 22.2858, lng: 70.7719 },
  "Madhapar Choke": { lat: 22.3211, lng: 70.7733 },
};

export default function NavigatePage() {
  const {
    state,
    stopNavigation,
    speakDirection,
    setNavigationState
  } = useNavigation();

  const [startPoint, setStartPoint] = useState("");
  const [endPoint, setEndPoint] = useState("");

  // ── Handle Search Submit ──────────────────────────────────
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const start = startPoint.trim();
    const end = endPoint.trim();

    // Check if valid mappings exist (case-insensitive)
    const startKey = Object.keys(RAJKOT_LANDMARKS).find(k => k.toLowerCase() === start.toLowerCase());
    const endKey = Object.keys(RAJKOT_LANDMARKS).find(k => k.toLowerCase() === end.toLowerCase());

    if (startKey && endKey) {
      const startCoords = RAJKOT_LANDMARKS[startKey];
      const endCoords = RAJKOT_LANDMARKS[endKey];
      
      const distMeters = haversineDistance(startCoords.lat, startCoords.lng, endCoords.lat, endCoords.lng);
      const distStr = formatDistance(distMeters);
      const durStr = `${Math.round(distMeters / 80)} min`; // ~80m/min walking pace

      setNavigationState({
        isNavigating: true,
        destination: endKey,
        startLocation: startKey,
        currentStepIndex: 0,
        steps: [
          { instruction: `Head towards ${endKey}`, distance: distStr, duration: durStr, maneuver: "straight" }
        ],
        totalDistance: distStr,
        totalDuration: durStr,
        userLat: startCoords.lat,
        userLng: startCoords.lng,
        destLat: endCoords.lat,
        destLng: endCoords.lng,
        watchId: null
      });

      speakDirection(`Route calculated from ${startKey} to ${endKey}. Total distance is ${distStr}.`);
    } else {
      speakDirection("Please enter valid Rajkot landmarks from the database.");
    }
  };

  const currentStep = state.steps[state.currentStepIndex];

  return (
    <PageTransition>
      <div className="page-container-hero">
        {/* Header */}
        <PageSection>
          <div style={{ textAlign: "center", paddingTop: "12px" }}>
            <h1 className="ew-page-title-pro">
              <Compass size={28} className="text-accent" />
              Dual-Point <span className="text-accent">Telemetry</span>
            </h1>
            <p className="ew-page-subtitle-pro">
              Enter valid Rajkot landmarks to calculate precise Haversine distance
            </p>
          </div>
        </PageSection>

        {/* ═══════ Dual-Input Search Bar ═══════ */}
        {!state.isNavigating && (
          <PageSection>
            <form onSubmit={handleSearch} className="ew-search-bar" style={{ flexDirection: "column", gap: "12px", borderRadius: "16px", padding: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", width: "100%", background: "rgba(255,255,255,0.05)", borderRadius: "8px", padding: "8px 12px" }}>
                <MapPin size={20} className="ew-search-icon" style={{ color: "var(--text-muted)" }} />
                <input
                  type="text"
                  value={startPoint}
                  onChange={(e) => setStartPoint(e.target.value)}
                  placeholder='Starting Point (e.g. "Rajkot Station")'
                  className="ew-search-input"
                  style={{ background: "transparent", border: "none", color: "var(--text)", width: "100%", outline: "none", marginLeft: "12px" }}
                  aria-label="Starting Point"
                  required
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", width: "100%", background: "rgba(255,255,255,0.05)", borderRadius: "8px", padding: "8px 12px" }}>
                <MapPin size={20} className="ew-search-icon" style={{ color: "var(--accent)" }} />
                <input
                  type="text"
                  value={endPoint}
                  onChange={(e) => setEndPoint(e.target.value)}
                  placeholder='Destination Point (e.g. "Yagnik Road")'
                  className="ew-search-input"
                  style={{ background: "transparent", border: "none", color: "var(--text)", width: "100%", outline: "none", marginLeft: "12px" }}
                  aria-label="Destination Point"
                  required
                />
              </div>
              
              <button type="submit" className="btn btn-primary btn-full" style={{ marginTop: "8px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }} aria-label="Calculate Route">
                <NavIcon size={18} />
                Calculate Route
              </button>
            </form>
            
            <div style={{ marginTop: "24px", color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center" }}>
              <strong>Available Landmarks:</strong> Rajkot Station, Yagnik Road, Kalawad Road, Madhapar Choke
            </div>
          </PageSection>
        )}

        {/* ═══════ Active Navigation (Only shows after valid route lock-in) ═══════ */}
        {state.isNavigating && (
          <>
            {/* Route Summary */}
            <PageSection>
              <div className="ew-nav-summary">
                <div className="ew-nav-summary-header">
                  <MapPin size={20} className="text-accent" />
                  <div>
                    <div className="ew-nav-dest">{state.startLocation} to {state.destination}</div>
                    <div className="ew-nav-meta">
                      <Route size={14} />
                      {state.totalDistance} · {state.totalDuration}
                    </div>
                  </div>
                </div>
              </div>
            </PageSection>

            {/* Current Step */}
            {currentStep && (
              <PageSection>
                <div className="ew-current-step">
                  <div className="ew-current-step-badge">ROUTE METRICS</div>
                  <p className="ew-current-step-text">Calculated via pure client-side Haversine formula.</p>
                  <div className="ew-current-step-meta">
                    <span>{currentStep.distance}</span>
                    <span>·</span>
                    <span>{currentStep.duration}</span>
                  </div>
                </div>
              </PageSection>
            )}

            {/* Stop Button */}
            <PageSection>
              <button
                className="ew-stop-nav-btn"
                onClick={stopNavigation}
                aria-label="Stop navigation"
              >
                <StopCircle size={22} />
                Clear Route
              </button>
            </PageSection>
          </>
        )}
      </div>
    </PageTransition>
  );
}

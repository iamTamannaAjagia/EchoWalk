"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { haversineDistance, formatDistance } from "@/lib/haversine";

// ─── Gujarat Cities for Priority Search ────────────────────
export const GUJARAT_CITIES = [
  "Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar",
  "Jamnagar", "Junagadh", "Gandhinagar", "Anand", "Nadiad",
  "Morbi", "Mehsana", "Bharuch", "Navsari", "Kutch",
  "Palanpur", "Valsad", "Porbandar", "Godhra", "Dahod",
  "Botad", "Veraval", "Amreli", "Surendranagar", "Patan",
];

// ─── Types ─────────────────────────────────────────────────

export interface RecentTrip {
  id: string;
  destination: string;
  timestamp: string;
  lat?: number;
  lng?: number;
}

export interface NavigationStep {
  instruction: string;
  distance: string;
  duration: string;
  maneuver?: string;
}

export interface NavigationState {
  isNavigating: boolean;
  destination: string | null;
  startLocation?: string | null;
  currentStepIndex: number;
  steps: NavigationStep[];
  totalDistance: string;
  totalDuration: string;
  userLat: number | null;
  userLng: number | null;
  watchId: number | null;
  destLat: number | null;
  destLng: number | null;
}

interface NavigationContextValue {
  state: NavigationState;
  recentTrips: RecentTrip[];
  startNavigation: (destination: string) => Promise<void>;
  stopNavigation: () => void;
  addRecentTrip: (destination: string) => void;
  clearRecentTrips: () => void;
  speakDirection: (text: string) => void;
  searchWithGujaratPriority: (query: string) => string;
  setNavigationState: React.Dispatch<React.SetStateAction<NavigationState>>;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

const STORAGE_KEY_TRIPS = "echowalk-recent-trips";
const MAX_RECENT_TRIPS = 10;

// ─── Male Voice Helper ─────────────────────────────────────

function getMaleVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.name.includes("Google UK English Male")) ||
    voices.find((v) => v.name.includes("Microsoft Ravi")) ||
    voices.find((v) => v.name.toLowerCase().includes("male") && v.lang.startsWith("en")) ||
    voices.find((v) => v.lang.startsWith("en")) ||
    voices[0] ||
    null
  );
}

// ─── Provider ──────────────────────────────────────────────

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<NavigationState>({
    isNavigating: false,
    destination: null,
    currentStepIndex: 0,
    steps: [],
    totalDistance: "",
    totalDuration: "",
    userLat: null,
    userLng: null,
    watchId: null,
    destLat: null,
    destLng: null,
  });

  const [recentTrips, setRecentTrips] = useState<RecentTrip[]>([]);

  // Load recent trips from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TRIPS);
      if (saved) setRecentTrips(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  // Save recent trips
  const saveTrips = useCallback((trips: RecentTrip[]) => {
    setRecentTrips(trips);
    try {
      localStorage.setItem(STORAGE_KEY_TRIPS, JSON.stringify(trips));
    } catch {
      // ignore
    }
  }, []);

  // Add a recent trip + persist to server
  const addRecentTrip = useCallback((destination: string) => {
    setRecentTrips((prev) => {
      const filtered = prev.filter(
        (t) => t.destination.toLowerCase() !== destination.toLowerCase()
      );
      const newTrip: RecentTrip = {
        id: Date.now().toString(),
        destination,
        timestamp: new Date().toISOString(),
      };
      const updated = [newTrip, ...filtered].slice(0, MAX_RECENT_TRIPS);
      try {
        localStorage.setItem(STORAGE_KEY_TRIPS, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    // Persist to server
    fetch("/api/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "location", destination }),
    }).catch(() => { /* silent fail */ });
  }, []);

  const clearRecentTrips = useCallback(() => {
    saveTrips([]);
  }, [saveTrips]);

  // Gujarat-priority search
  const searchWithGujaratPriority = useCallback((query: string): string => {
    const lower = query.toLowerCase();
    const mentionsGujarat = lower.includes("gujarat") ||
      GUJARAT_CITIES.some((c) => lower.includes(c.toLowerCase()));
    if (mentionsGujarat) return query;
    return `${query}, Gujarat, India`;
  }, []);

  // Speak a direction — Male Soft Helping Voice
  const speakDirection = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = 0.9;
    utterance.rate = 0.95;
    utterance.volume = 1.0;

    const voice = getMaleVoice();
    if (voice) utterance.voice = voice;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  // Start navigation
  const startNavigation = useCallback(
    async (destination: string) => {
      addRecentTrip(destination);

      // Get user location
      const position = await new Promise<GeolocationPosition | null>((resolve) => {
        if (!navigator.geolocation) { resolve(null); return; }
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve(pos),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
      });

      if (!position) {
        speakDirection("Unable to access your location. Please enable GPS and try again.");
        return;
      }

      const userLat = position.coords.latitude;
      const userLng = position.coords.longitude;

      // Mock destination coords slightly offset from user
      const destLat = userLat + 0.02;
      const destLng = userLng + 0.02;

      const initialDistMeters = haversineDistance(userLat, userLng, destLat, destLng);
      const initialDistStr = formatDistance(initialDistMeters);
      const initialMins = Math.round(initialDistMeters / 80);
      const initialDurStr = `${initialMins} min`;

      const gujaratDestination = searchWithGujaratPriority(destination);
      const steps: NavigationStep[] = [
        { instruction: `Head north toward ${gujaratDestination}`, distance: "200 m", duration: "1 min", maneuver: "straight" },
        { instruction: "Turn right at the next intersection", distance: "500 m", duration: "2 min", maneuver: "turn-right" },
        { instruction: "Continue straight on Ashram Road", distance: "1.2 km", duration: "4 min", maneuver: "straight" },
        { instruction: "Turn left toward CG Road", distance: "800 m", duration: "3 min", maneuver: "turn-left" },
        { instruction: `You have arrived at ${destination}`, distance: "0 m", duration: "0 min", maneuver: "arrive" },
      ];

      setState({
        isNavigating: true, destination, currentStepIndex: 0, steps,
        totalDistance: initialDistStr, totalDuration: initialDurStr,
        userLat, userLng, watchId: null, destLat, destLng,
      });

      speakDirection(
        `Navigation started to ${destination}. Total distance: ${initialDistStr}. Estimated time: ${initialDurStr}. ${steps[0].instruction}.`
      );

      // GPS watch
      if (navigator.geolocation) {
        const watchId = navigator.geolocation.watchPosition(
          (pos) => {
            setState((prev) => {
              if (!prev.isNavigating || prev.destLat === null || prev.destLng === null) return prev;
              const newLat = pos.coords.latitude;
              const newLng = pos.coords.longitude;
              const distMeters = haversineDistance(newLat, newLng, prev.destLat, prev.destLng);
              return {
                ...prev,
                userLat: newLat,
                userLng: newLng,
                totalDistance: formatDistance(distMeters),
                totalDuration: `${Math.round(distMeters / 80)} min`,
              };
            });
          },
          () => { /* GPS error — keep last known */ },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
        setState((prev) => ({ ...prev, watchId }));
      }

      // No automatic simulation loop: navigation state updates purely deterministically
    },
    [addRecentTrip, searchWithGujaratPriority, speakDirection]
  );

  // Stop navigation
  const stopNavigation = useCallback(() => {
    if (state.watchId !== null) {
      navigator.geolocation.clearWatch(state.watchId);
    }
    window.dispatchEvent(new Event("echowalk-stop-nav"));
    setState({
      isNavigating: false, destination: null, currentStepIndex: 0,
      steps: [], totalDistance: "", totalDuration: "",
      userLat: null, userLng: null, watchId: null, destLat: null, destLng: null,
    });
    speakDirection("Navigation stopped.");
  }, [state.watchId, speakDirection]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (state.watchId !== null) {
        navigator.geolocation.clearWatch(state.watchId);
      }
    };
  }, [state.watchId]);

  return (
    <NavigationContext.Provider
      value={{
        state, recentTrips, startNavigation, stopNavigation,
        addRecentTrip, clearRecentTrips, speakDirection,
        searchWithGujaratPriority, setNavigationState: setState,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error("useNavigation must be used within a <NavigationProvider>");
  }
  return ctx;
}

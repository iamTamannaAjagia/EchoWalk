"use client";

import { useState } from "react";
import { VoiceCommand } from "@/components/a11y/VoiceCommand";

/**
 * VoiceCommandToggle — Client-side wrapper for voice commands.
 * Renders a toggle button in the top-right corner and the VoiceCommand listener.
 * Placed in the layout so it persists across all pages.
 */
export function VoiceCommandToggle() {
  const [enabled, setEnabled] = useState(false);

  return (
    <>
      {/* Toggle Button */}
      <button
        type="button"
        className={`voice-toggle ${enabled ? "voice-toggle-active" : ""}`}
        onClick={() => setEnabled((prev) => !prev)}
        aria-label={
          enabled ? "Disable voice commands" : "Enable voice commands"
        }
        aria-pressed={enabled}
        title={enabled ? "Voice commands ON" : "Voice commands OFF"}
      >
        <svg
          width="22"
          height="22"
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
      </button>

      {/* Voice Command Listener (only active when enabled) */}
      <VoiceCommand
        enabled={enabled}
        debounceMs={300}
        minConfidence={0.6}
        onError={(err) => {
          console.warn("[VoiceCommand]", err);
        }}
      />
    </>
  );
}

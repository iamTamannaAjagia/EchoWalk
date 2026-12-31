"use client";

import {
  useRef,
  useCallback,
  type ButtonHTMLAttributes,
  type ReactNode,
  type KeyboardEvent,
} from "react";
import { useSpeech } from "@/contexts/SpeechContext";
import { useFeedback } from "@/hooks/useFeedback";

// ─── Props ─────────────────────────────────────────────────

interface A11yButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onKeyDown"> {
  /** Visual variant */
  variant?: "primary" | "secondary" | "danger" | "ghost";
  /** Size */
  size?: "sm" | "md" | "lg";
  /** Loading state */
  isLoading?: boolean;
  /** Full width */
  fullWidth?: boolean;
  /** Icon rendered before text */
  icon?: ReactNode;
  /**
   * The text that will be spoken when the button gains focus or is hovered.
   * Defaults to aria-label, then innerText content.
   */
  speakLabel?: string;
  /**
   * If true, speak the label on hover (onMouseEnter) in addition to focus.
   * Default: true
   */
  speakOnHover?: boolean;
  /**
   * If true, trigger haptic feedback on click.
   * Default: true
   */
  hapticOnClick?: boolean;
  /**
   * Custom keyboard handler. Called AFTER Space/Enter handling.
   */
  onKeyAction?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  children: ReactNode;
}

/**
 * A11yButton — High-Intelligence Accessible Button
 *
 * Behavior:
 * 1. On focus (Tab navigation): automatically speaks its aria-label
 *    via the SpeechContext. Cancels any previous speech first.
 * 2. On hover: same TTS behavior (for sighted keyboard+mouse users)
 * 3. Explicit Space/Enter handling with event.preventDefault() to
 *    prevent scroll-on-space and double-fire issues.
 * 4. Haptic feedback on click (navigator.vibrate).
 * 5. Earcon feedback: blip on success, thud on error states.
 *
 * This component wraps the standard HTML <button> and adds the
 * multimodal "Voice + Haptic" layer from Day 2.
 */
export function A11yButton({
  variant = "primary",
  size = "md",
  isLoading = false,
  fullWidth = false,
  icon,
  speakLabel,
  speakOnHover = true,
  hapticOnClick = true,
  onKeyAction,
  children,
  disabled,
  className = "",
  onClick,
  onFocus,
  onMouseEnter,
  ...props
}: A11yButtonProps) {
  const { speak, cancel } = useSpeech();
  const { blip } = useFeedback();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isDisabled = disabled || isLoading;

  // ── Resolve what text to speak ───────────────────────────
  const getLabel = useCallback((): string => {
    if (speakLabel) return speakLabel;
    if (props["aria-label"]) return props["aria-label"];
    // Fallback: extract text content from the button
    if (buttonRef.current) {
      return buttonRef.current.textContent?.trim() ?? "";
    }
    return "";
  }, [speakLabel, props]);

  // ── Speak on Focus ───────────────────────────────────────
  // When a user Tabs to this button, cancel previous speech
  // and immediately announce this button's label.
  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLButtonElement>) => {
      const label = getLabel();
      if (label) {
        // cancel() + speak() ensures no "audio clutter"
        cancel();
        speak(label, {
          priority: "high",
          interruptible: true,
        });
      }
      onFocus?.(e);
    },
    [getLabel, speak, cancel, onFocus]
  );

  // ── Speak on Hover ───────────────────────────────────────
  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!speakOnHover) return;
      const label = getLabel();
      if (label) {
        cancel();
        speak(label, {
          priority: "normal",
          interruptible: true,
        });
      }
      onMouseEnter?.(e);
    },
    [speakOnHover, getLabel, speak, cancel, onMouseEnter]
  );

  // ── Click handler with haptic feedback ───────────────────
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isDisabled) return;
      if (hapticOnClick) {
        blip();
      }
      onClick?.(e);
    },
    [isDisabled, hapticOnClick, blip, onClick]
  );

  // ── Explicit Space/Enter handling ────────────────────────
  // Why: Some browsers scroll on Space for buttons, and we want
  // to ensure consistent behavior + prevent double-fire from
  // both keydown and click events.
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => {
      if (isDisabled) return;

      if (e.key === " " || e.key === "Enter") {
        // Prevent Space from scrolling the page
        e.preventDefault();

        // Trigger the click
        buttonRef.current?.click();
      }

      // Allow custom key handling for additional shortcuts
      onKeyAction?.(e);
    },
    [isDisabled, onKeyAction]
  );

  return (
    <button
      ref={buttonRef}
      className={`btn btn-${variant} btn-${size} ${fullWidth ? "btn-full" : ""} ${className}`}
      disabled={isDisabled}
      aria-disabled={isDisabled}
      aria-busy={isLoading}
      onFocus={handleFocus}
      onMouseEnter={handleMouseEnter}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...props}
    >
      {isLoading ? (
        <span className="btn-spinner" aria-hidden="true">
          <svg
            className="animate-spin"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
              strokeDasharray="60"
              strokeDashoffset="15"
              strokeLinecap="round"
            />
          </svg>
        </span>
      ) : icon ? (
        <span className="btn-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}

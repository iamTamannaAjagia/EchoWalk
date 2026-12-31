"use client";

import { useId } from "react";

interface ToggleProps {
  /** Current checked state */
  checked: boolean;
  /** Called when toggled */
  onChange: (checked: boolean) => void;
  /** Accessible label */
  label: string;
  /** Optional description text below the label */
  description?: string;
  /** Whether the toggle is disabled */
  disabled?: boolean;
  /** ID override (auto-generated if not provided) */
  id?: string;
}

/**
 * Accessible Toggle Switch.
 * - Uses role="switch" and aria-checked
 * - Keyboard operable (Space/Enter)
 * - High-contrast aware
 */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id: idProp,
}: ToggleProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const descId = `${id}-desc`;

  return (
    <div className="toggle-group">
      <div className="toggle-label-wrapper">
        <label htmlFor={id} className="toggle-label">
          {label}
        </label>
        {description && (
          <p id={descId} className="toggle-description">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`toggle-switch ${checked ? "toggle-on" : "toggle-off"}`}
      >
        <span className="toggle-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

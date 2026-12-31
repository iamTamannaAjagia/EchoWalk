"use client";

import { useId } from "react";

interface SliderProps {
  /** Current value */
  value: number;
  /** Called when value changes */
  onChange: (value: number) => void;
  /** Minimum value */
  min: number;
  /** Maximum value */
  max: number;
  /** Step increment */
  step?: number;
  /** Accessible label */
  label: string;
  /** Format the value for screen reader announcement */
  valueText?: (value: number) => string;
  /** Unit to display next to the value */
  unit?: string;
  /** Whether the slider is disabled */
  disabled?: boolean;
  /** ID override */
  id?: string;
}

/**
 * Accessible Slider / Range input.
 * - aria-valuemin, aria-valuemax, aria-valuenow, aria-valuetext
 * - Keyboard operable (arrow keys built-in)
 * - Visual percentage fill
 * - High-contrast aware
 */
export function Slider({
  value,
  onChange,
  min,
  max,
  step = 0.1,
  label,
  valueText,
  unit = "",
  disabled = false,
  id: idProp,
}: SliderProps) {
  const autoId = useId();
  const id = idProp ?? autoId;

  const percentage = ((value - min) / (max - min)) * 100;
  const formattedValue = valueText
    ? valueText(value)
    : `${value}${unit}`;

  return (
    <div className="slider-group">
      <div className="slider-header">
        <label htmlFor={id} className="slider-label">
          {label}
        </label>
        <output htmlFor={id} className="slider-value">
          {formattedValue}
        </output>
      </div>
      <input
        id={id}
        type="range"
        role="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={formattedValue}
        disabled={disabled}
        className="slider-input"
        style={
          {
            "--slider-fill": `${percentage}%`,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

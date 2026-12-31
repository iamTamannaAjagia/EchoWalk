"use client";

import { type ReactNode } from "react";
import { FocusTrap } from "@/components/a11y/FocusTrap";

interface ModalProps {
  /** Whether the modal is open */
  isOpen: boolean;
  /** Called when the modal should close */
  onClose: () => void;
  /** Modal title — used for aria-labelledby */
  title: string;
  /** Optional description — used for aria-describedby */
  description?: string;
  /** Modal content */
  children: ReactNode;
  /** Whether clicking the backdrop closes the modal */
  closeOnBackdrop?: boolean;
  /** Size variant */
  size?: "sm" | "md" | "lg";
}

/**
 * Accessible Modal using FocusTrap.
 * - aria-modal, role="dialog", aria-labelledby, aria-describedby
 * - Focus trapped inside when open
 * - Escape to close
 * - Backdrop click to close (configurable)
 * - Smooth scale + fade animation
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  closeOnBackdrop = true,
  size = "md",
}: ModalProps) {
  if (!isOpen) return null;

  const sizeClasses = {
    sm: "modal-sm",
    md: "modal-md",
    lg: "modal-lg",
  };

  return (
    <div className="modal-overlay" role="presentation">
      {/* Backdrop */}
      <div
        className="modal-backdrop"
        onClick={closeOnBackdrop ? onClose : undefined}
        aria-hidden="true"
      />

      {/* Modal */}
      <FocusTrap
        active={isOpen}
        escapeDeactivates
        onDeactivate={onClose}
        returnFocus
        className="modal-trap-wrapper"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          aria-describedby={description ? "modal-description" : undefined}
          className={`modal-panel ${sizeClasses[size]}`}
        >
          {/* Header */}
          <div className="modal-header">
            <h2 id="modal-title" className="modal-title">
              {title}
            </h2>
            <button
              onClick={onClose}
              className="modal-close-btn"
              aria-label="Close dialog"
              type="button"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M15 5L5 15M5 5l10 10"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          {/* Description */}
          {description && (
            <p id="modal-description" className="modal-description">
              {description}
            </p>
          )}

          {/* Content */}
          <div className="modal-content">{children}</div>
        </div>
      </FocusTrap>
    </div>
  );
}

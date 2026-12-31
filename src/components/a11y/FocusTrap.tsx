"use client";

import { useEffect, useRef, useCallback, type ReactNode } from "react";

// All focusable element selectors
const FOCUSABLE_SELECTORS = [
  'a[href]:not([disabled]):not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
  '[contenteditable="true"]',
].join(", ");

interface FocusTrapProps {
  children: ReactNode;
  /** Whether the trap is currently active */
  active?: boolean;
  /** Whether pressing Escape deactivates the trap */
  escapeDeactivates?: boolean;
  /** Called when the trap is deactivated (via Escape or programmatically) */
  onDeactivate?: () => void;
  /** Selector for the element to receive initial focus */
  initialFocus?: string;
  /** Whether to return focus to the previously focused element on unmount */
  returnFocus?: boolean;
  /** Additional class name for the wrapper */
  className?: string;
}

/**
 * FocusTrap — traps keyboard focus (Tab / Shift+Tab) within its children.
 *
 * - On mount: saves the previously focused element, focuses the first focusable child
 * - On unmount: restores focus to the previously focused element
 * - Handles dynamic content via MutationObserver
 * - Escape key deactivation (configurable)
 */
export function FocusTrap({
  children,
  active = true,
  escapeDeactivates = true,
  onDeactivate,
  initialFocus,
  returnFocus = true,
  className,
}: FocusTrapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const focusableElementsRef = useRef<HTMLElement[]>([]);

  // Get all focusable elements within the container
  const updateFocusableElements = useCallback(() => {
    if (!containerRef.current) return;
    focusableElementsRef.current = Array.from(
      containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)
    );
  }, []);

  // Set initial focus
  useEffect(() => {
    if (!active || !containerRef.current) return;

    // Save the currently focused element
    previousFocusRef.current = document.activeElement as HTMLElement;

    updateFocusableElements();

    // Focus initial element or first focusable
    const timer = setTimeout(() => {
      if (initialFocus) {
        const el = containerRef.current?.querySelector<HTMLElement>(initialFocus);
        if (el) {
          el.focus();
          return;
        }
      }
      focusableElementsRef.current[0]?.focus();
    }, 50);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Restore focus on unmount
  useEffect(() => {
    return () => {
      if (returnFocus && previousFocusRef.current) {
        // Use setTimeout to ensure the element is still in the DOM
        const el = previousFocusRef.current;
        setTimeout(() => {
          if (el && document.contains(el)) {
            el.focus();
          }
        }, 0);
      }
    };
  }, [returnFocus]);

  // Watch for DOM mutations (dynamic content)
  useEffect(() => {
    if (!active || !containerRef.current) return;

    const observer = new MutationObserver(() => {
      updateFocusableElements();
    });

    observer.observe(containerRef.current, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "tabindex", "href"],
    });

    return () => observer.disconnect();
  }, [active, updateFocusableElements]);

  // Handle Tab/Shift+Tab and Escape
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!active) return;

      if (e.key === "Escape" && escapeDeactivates) {
        e.preventDefault();
        e.stopPropagation();
        onDeactivate?.();
        return;
      }

      if (e.key !== "Tab") return;

      updateFocusableElements();
      const elements = focusableElementsRef.current;

      if (elements.length === 0) {
        e.preventDefault();
        return;
      }

      const firstElement = elements[0];
      const lastElement = elements[elements.length - 1];

      if (e.shiftKey) {
        // Shift+Tab: if on first element, wrap to last
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab: if on last element, wrap to first
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    },
    [active, escapeDeactivates, onDeactivate, updateFocusableElements]
  );

  if (!active) {
    return <>{children}</>;
  }

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      className={className}
      // Ensure the container itself doesn't interfere with focus flow
      style={{ outline: "none" }}
    >
      {children}
    </div>
  );
}

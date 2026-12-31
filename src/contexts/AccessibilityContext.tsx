"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { A11yTheme } from "@/types/accessibility";

// ─── Context Shape ─────────────────────────────────────────

interface AccessibilityContextValue {
  /** Current active theme */
  theme: A11yTheme;
  /** Set the theme directly */
  setTheme: (theme: A11yTheme) => void;
  /** Toggle between default and high-contrast (remembers last HC scheme) */
  toggleHighContrast: () => void;
  /** Whether any high-contrast theme is active */
  isHighContrast: boolean;
  /** Whether the user prefers reduced motion */
  reducedMotion: boolean;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(
  null
);

// ─── Storage Keys ──────────────────────────────────────────

const STORAGE_KEY_THEME = "visionassist-theme";
const STORAGE_KEY_HC_SCHEME = "visionassist-hc-scheme";

// ─── Provider ──────────────────────────────────────────────

interface AccessibilityProviderProps {
  children: ReactNode;
}

export function AccessibilityProvider({
  children,
}: AccessibilityProviderProps) {
  const [theme, setThemeState] = useState<A11yTheme>(A11yTheme.DEFAULT);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lastHCScheme, setLastHCScheme] = useState<A11yTheme>(
    A11yTheme.HIGH_CONTRAST_YELLOW
  );

  // Load persisted theme on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_THEME) as A11yTheme;
      if (stored && Object.values(A11yTheme).includes(stored)) {
        setThemeState(stored);
      }
      const storedScheme = localStorage.getItem(
        STORAGE_KEY_HC_SCHEME
      ) as A11yTheme;
      if (
        storedScheme &&
        (storedScheme === A11yTheme.HIGH_CONTRAST_YELLOW ||
          storedScheme === A11yTheme.HIGH_CONTRAST_GREEN)
      ) {
        setLastHCScheme(storedScheme);
      }
    } catch {
      // localStorage not available (SSR)
    }

    // Detect prefers-reduced-motion
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Apply theme to <html> data attribute whenever it changes
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_KEY_THEME, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setTheme = useCallback(
    (newTheme: A11yTheme) => {
      setThemeState(newTheme);
      if (
        newTheme === A11yTheme.HIGH_CONTRAST_YELLOW ||
        newTheme === A11yTheme.HIGH_CONTRAST_GREEN
      ) {
        setLastHCScheme(newTheme);
        try {
          localStorage.setItem(STORAGE_KEY_HC_SCHEME, newTheme);
        } catch {
          // ignore
        }
      }
    },
    []
  );

  const toggleHighContrast = useCallback(() => {
    setThemeState((current) => {
      if (current === A11yTheme.DEFAULT) {
        return lastHCScheme;
      }
      return A11yTheme.DEFAULT;
    });
  }, [lastHCScheme]);

  const isHighContrast = theme !== A11yTheme.DEFAULT;

  return (
    <AccessibilityContext.Provider
      value={{
        theme,
        setTheme,
        toggleHighContrast,
        isHighContrast,
        reducedMotion,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error(
      "useAccessibility must be used within an <AccessibilityProvider>"
    );
  }
  return ctx;
}

// ============================================================
// VisionAssist — Accessibility Configuration Types
// ============================================================

/** Available theme modes for the application */
export enum A11yTheme {
  /** Default dark theme */
  DEFAULT = "default",
  /** High contrast: Yellow (#FFFF00) text on Black (#000000) background */
  HIGH_CONTRAST_YELLOW = "high-contrast-yellow",
  /** High contrast: Green (#00FF00) text on Black (#000000) background */
  HIGH_CONTRAST_GREEN = "high-contrast-green",
}

/** CSS variable values for each theme */
export interface ThemeColors {
  /** Background color */
  background: string;
  /** Primary text color */
  text: string;
  /** Accent / interactive color */
  accent: string;
  /** Border color */
  border: string;
  /** Surface color (cards, panels) */
  surface: string;
  /** Muted text color */
  textMuted: string;
}

/** Mapping of themes to their CSS color values */
export const THEME_COLORS: Record<A11yTheme, ThemeColors> = {
  [A11yTheme.DEFAULT]: {
    background: "#0F0F13",
    text: "#E4E4E7",
    accent: "#818CF8",
    border: "#27272A",
    surface: "#18181B",
    textMuted: "#71717A",
  },
  [A11yTheme.HIGH_CONTRAST_YELLOW]: {
    background: "#000000",
    text: "#FFFF00",
    accent: "#FFFF00",
    border: "#FFFF00",
    surface: "#0A0A00",
    textMuted: "#CCCC00",
  },
  [A11yTheme.HIGH_CONTRAST_GREEN]: {
    background: "#000000",
    text: "#00FF00",
    accent: "#00FF00",
    border: "#00FF00",
    surface: "#000A00",
    textMuted: "#00CC00",
  },
};

/** Configuration for the FocusTrap component */
export interface FocusTrapConfig {
  /** Selector or ref for the element to receive initial focus */
  initialFocus?: string | HTMLElement;
  /** Whether to return focus to the previously focused element on deactivation */
  returnFocus: boolean;
  /** Whether pressing Escape deactivates the trap */
  escapeDeactivates: boolean;
  /** Whether clicking outside the trap deactivates it */
  clickOutsideDeactivates: boolean;
  /** Callback when the trap is deactivated */
  onDeactivate?: () => void;
}

/** Configuration for the RouteAnnouncer component */
export interface RouteAnnouncementConfig {
  /** aria-live politeness level */
  politeness: "polite" | "assertive";
  /** Delay in ms before announcing (allows page to settle) */
  delay: number;
  /** Whether to also trigger TTS via SpeechContext */
  speakAnnouncement: boolean;
  /** Prefix for the announcement, e.g. "Navigated to" */
  prefix: string;
}

/** Accessibility preferences stored in the application state */
export interface AccessibilityState {
  /** Current theme */
  theme: A11yTheme;
  /** Whether reduced motion is preferred */
  reducedMotion: boolean;
  /** Whether screen reader mode is active (enables extra aria attributes) */
  screenReaderMode: boolean;
  /** Font size multiplier */
  fontSizeMultiplier: number;
  /** Focus indicator style */
  focusIndicatorStyle: "default" | "enhanced";
}

/** Route-to-title mapping for the RouteAnnouncer */
export const ROUTE_TITLES: Record<string, string> = {
  "/": "Home — VisionAssist Dashboard",
  "/camera": "Camera — Capture & Analyze",
  "/settings": "Settings — Accessibility Preferences",
  "/history": "History — Past Transcripts",
};

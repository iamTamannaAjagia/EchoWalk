"use client";

import React, { type ReactNode } from "react";
import { AccessibilityProvider } from "./AccessibilityContext";
import { SpeechProvider } from "./SpeechContext";
import { NavigationProvider } from "./NavigationContext";

interface AppProvidersProps {
  children: ReactNode;
}

/**
 * Composes all application-level providers.
 * Import this once in the root layout.
 */
export function AppProviders({ children }: AppProvidersProps) {
  return (
    <AccessibilityProvider>
      <SpeechProvider>
        <NavigationProvider>{children}</NavigationProvider>
      </SpeechProvider>
    </AccessibilityProvider>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ROUTE_TITLES } from "@/types/accessibility";
import { useSpeech } from "@/contexts/SpeechContext";

/**
 * RouteAnnouncer — announces page titles to screen readers via aria-live
 * and speaks them aloud via the SpeechContext TTS engine.
 *
 * Renders a visually-hidden live region that updates on every route change.
 */
export function RouteAnnouncer() {
  const pathname = usePathname();
  const { speak, cancel } = useSpeech();
  const [announcement, setAnnouncement] = useState("");
  const previousPathRef = useRef(pathname);

  useEffect(() => {
    // Skip the initial mount — only announce actual navigation
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;

    // Determine page title from route map, or generate from pathname
    const title =
      ROUTE_TITLES[pathname] ??
      `Navigated to ${pathname.replace(/\//g, " ").trim() || "Home"}`;

    // Small delay to let the page DOM settle before announcing
    const timer = setTimeout(() => {
      setAnnouncement(title);

      // Cancel any in-progress speech, then speak the new page title
      cancel();
      speak(title, {
        priority: "high",
        interruptible: true,
        rate: 1.0,
      });
    }, 150);

    return () => clearTimeout(timer);
  }, [pathname, speak, cancel]);

  return (
    <div
      role="status"
      aria-live="assertive"
      aria-atomic="true"
      className="route-announcer"
    >
      {announcement}
    </div>
  );
}

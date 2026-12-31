"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSpeech } from "@/contexts/SpeechContext";
import { EarconType } from "@/types/speech";
import {
  Home,
  Navigation as NavIcon,
  ScanEye,
  Info,
  Phone,
  Settings,
  Clock,
  Footprints,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/navigate", label: "Navigate", icon: NavIcon },
  { href: "/scanner", label: "Scanner", icon: ScanEye },
  { href: "/history", label: "History", icon: Clock },
  { href: "/about", label: "About", icon: Info },
  { href: "/contact", label: "Contact", icon: Phone },
  { href: "/settings", label: "Settings", icon: Settings },
];

/**
 * EchoWalk Pro — Premium Top Navigation Bar.
 * Glassmorphic, with liquid underline active state.
 */
export function Navigation() {
  const pathname = usePathname();
  const { playEarcon } = useSpeech();

  return (
    <nav className="top-nav" aria-label="Main navigation">
      {/* Brand */}
      <Link href="/" className="top-nav-brand" aria-label="EchoWalk Pro Home">
        <span className="top-nav-brand-icon" aria-hidden="true" style={{ padding: '4px' }}>
          <svg width="0" height="0">
            <linearGradient id="footprints-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop stopColor="#FF4500" offset="0%" />
              <stop stopColor="#F59E0B" offset="100%" />
            </linearGradient>
          </svg>
          <Footprints size={28} style={{ stroke: "url(#footprints-gradient)" }} />
        </span>
        <span className="top-nav-brand-text">
          Echo<span className="text-accent">Walk</span> Pro
        </span>
      </Link>

      {/* Nav Links */}
      <ul className="top-nav-list" role="list">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`top-nav-link ${isActive ? "top-nav-active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                onClick={() => {
                  if (!isActive) playEarcon(EarconType.NAVIGATION);
                }}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="top-nav-link-label">{item.label}</span>
                {isActive && <span className="liquid-underline" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

"use client";

// =============================================================================
// src/components/ui/ScanlineOverlay.tsx
// Scanline Overlay — CRT Phosphor Line Effect
// Lightweight overlay for cards, panels and sections.
// Unlike CRTEffect (full-page), this targets individual elements.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef } from "react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ScanlineColor = "green" | "black" | "amber" | "red" | "blue" | "white";

export interface ScanlineOverlayProps {
  /** Line density in px — smaller = more lines */
  lineHeight?:   number;
  /** Opacity of dark bands 0–1 */
  opacity?:      number;
  /** Base color of the scanlines */
  color?:        ScanlineColor;
  /** Animate lines scrolling downward */
  animated?:     boolean;
  /** Duration of one full scroll cycle in seconds */
  animDuration?: number;
  /** CSS mix-blend-mode */
  blendMode?:    string;
  /** Additional inline styles */
  style?:        React.CSSProperties;
  /** Additional className */
  className?:    string;
  /** z-index of the overlay */
  zIndex?:       number;
  /** If true, renders as absolute (fits parent) instead of fixed */
  absolute?:     boolean;
}

// ---------------------------------------------------------------------------
// Color map
// ---------------------------------------------------------------------------

const COLOR_MAP: Record<ScanlineColor, string> = {
  green:  "0, 255, 0",
  black:  "0, 0, 0",
  amber:  "255, 204, 0",
  red:    "200, 16, 46",
  blue:   "59, 130, 246",
  white:  "255, 255, 255",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ScanlineOverlay({
  lineHeight   = 4,
  opacity      = 0.18,
  color        = "black",
  animated     = false,
  animDuration = 8,
  blendMode    = "normal",
  style,
  className    = "",
  zIndex       = 10,
  absolute     = true,
}: ScanlineOverlayProps) {
  const rgb = COLOR_MAP[color];

  const backgroundImage = `repeating-linear-gradient(
    0deg,
    transparent,
    transparent ${lineHeight - 1}px,
    rgba(${rgb}, ${opacity}) ${lineHeight - 1}px,
    rgba(${rgb}, ${opacity}) ${lineHeight}px
  )`;

  const animationStyle: React.CSSProperties = animated
    ? {
        animation:     `scanline-scroll-local ${animDuration}s linear infinite`,
        backgroundSize: `100% ${lineHeight * 2}px`,
      }
    : {};

  return (
    <>
      {animated && (
        <style>{`
          @keyframes scanline-scroll-local {
            0%   { background-position: 0 0; }
            100% { background-position: 0 ${lineHeight * 100}px; }
          }
        `}</style>
      )}
      <div
        aria-hidden
        className={`pointer-events-none ${absolute ? "absolute" : "fixed"} inset-0 ${className}`}
        style={{
          zIndex,
          backgroundImage,
          mixBlendMode: blendMode as React.CSSProperties["mixBlendMode"],
          ...animationStyle,
          ...style,
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Canvas variant — for pixel-perfect control
// ---------------------------------------------------------------------------

export interface ScanlineCanvasProps {
  /** Target element ref to match size */
  targetRef?:    React.RefObject<HTMLElement>;
  lineHeight?:   number;
  opacity?:      number;
  color?:        ScanlineColor;
  className?:    string;
  style?:        React.CSSProperties;
}

export function ScanlineCanvas({
  lineHeight = 4,
  opacity    = 0.15,
  color      = "black",
  className  = "",
  style,
}: ScanlineCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rgb       = COLOR_MAP[color];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      canvas.width  = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let y = 0; y < canvas.height; y += lineHeight) {
        ctx.fillStyle = `rgba(${rgb}, ${opacity})`;
        ctx.fillRect(0, y + lineHeight - 1, canvas.width, 1);
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [lineHeight, opacity, rgb]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
      style={{ zIndex: 10, ...style }}
    />
  );
}

// ---------------------------------------------------------------------------
// Preset variants — convenience wrappers
// ---------------------------------------------------------------------------

/** Standard CRT scanlines — dark bands on black background */
export function CRTScanlines({
  opacity   = 0.2,
  className = "",
}: {
  opacity?:   number;
  className?: string;
}) {
  return (
    <ScanlineOverlay
      color="black"
      lineHeight={4}
      opacity={opacity}
      absolute
      className={className}
    />
  );
}

/** Phosphor green shimmer — subtle green tint lines */
export function PhosphorScanlines({
  opacity   = 0.06,
  className = "",
}: {
  opacity?:   number;
  className?: string;
}) {
  return (
    <ScanlineOverlay
      color="green"
      lineHeight={2}
      opacity={opacity}
      blendMode="screen"
      absolute
      className={className}
    />
  );
}

/** Amber monitor scanlines */
export function AmberScanlines({
  opacity   = 0.12,
  className = "",
}: {
  opacity?:   number;
  className?: string;
}) {
  return (
    <ScanlineOverlay
      color="amber"
      lineHeight={3}
      opacity={opacity}
      blendMode="multiply"
      absolute
      className={className}
    />
  );
}

/** Animated scrolling scanline (for loading states) */
export function AnimatedScanlines({
  speed     = 6,
  opacity   = 0.15,
  className = "",
}: {
  speed?:     number;
  opacity?:   number;
  className?: string;
}) {
  return (
    <ScanlineOverlay
      color="black"
      lineHeight={4}
      opacity={opacity}
      animated
      animDuration={speed}
      absolute
      className={className}
    />
  );
}

/** SERN alert scanlines — red tint */
export function SERNScanlines({
  opacity   = 0.08,
  className = "",
}: {
  opacity?:   number;
  className?: string;
}) {
  return (
    <ScanlineOverlay
      color="red"
      lineHeight={3}
      opacity={opacity}
      blendMode="screen"
      absolute
      className={className}
    />
  );
}

// ---------------------------------------------------------------------------
// Card with scanlines — convenience wrapper component
// ---------------------------------------------------------------------------

export interface ScanlineCardProps {
  children:       React.ReactNode;
  scanlineOpacity?: number;
  scanlineColor?: ScanlineColor;
  className?:     string;
  style?:         React.CSSProperties;
}

export function ScanlineCard({
  children,
  scanlineOpacity = 0.15,
  scanlineColor   = "black",
  className       = "",
  style,
}: ScanlineCardProps) {
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={style}
    >
      {children}
      <ScanlineOverlay
        color={scanlineColor}
        opacity={scanlineOpacity}
        absolute
        zIndex={10}
        blendMode="multiply"
      />
    </div>
  );
}

export default ScanlineOverlay;
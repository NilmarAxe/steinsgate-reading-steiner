"use client";

// =============================================================================
// src/components/ui/GlitchText.tsx
// Glitch Text — Temporal Distortion Typography
// CSS + canvas-based text glitch with multiple variants,
// trigger modes, color aberration and character scramble.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState, useCallback } from "react";
import { motion }                                   from "framer-motion";

// ---------------------------------------------------------------------------
// Character sets for scramble effect
// ---------------------------------------------------------------------------

const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&!?><";
const KATAKANA_CHARS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン";
const HEX_CHARS      = "0123456789ABCDEF";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type GlitchVariant = "css" | "scramble" | "aberration" | "flicker" | "matrix";
export type GlitchTrigger = "always" | "hover" | "manual" | "interval";

export interface GlitchTextProps {
  text:          string;
  variant?:      GlitchVariant;
  trigger?:      GlitchTrigger;
  /** Intensity 0–1 */
  intensity?:    number;
  /** Interval in ms (trigger="interval" only) */
  intervalMs?:   number;
  /** Duration of one glitch cycle in ms */
  durationMs?:   number;
  /** For trigger="manual" */
  active?:       boolean;
  color?:        string;
  className?:    string;
  as?:           keyof JSX.IntrinsicElements;
  /** Called when a glitch cycle starts */
  onGlitch?:     () => void;
}

// ---------------------------------------------------------------------------
// CSS Glitch — uses ::before / ::after pseudo-elements via inline style
// ---------------------------------------------------------------------------

function CSSGlitch({
  text,
  color,
  intensity,
  active,
  className,
  Tag,
}: {
  text:      string;
  color:     string;
  intensity: number;
  active:    boolean;
  className: string;
  Tag:       keyof JSX.IntrinsicElements;
}) {
  const id = `glitch-${Math.random().toString(36).slice(2, 7)}`;

  return (
    <>
      <style>{`
        .${id} {
          position: relative;
          display:  inline-block;
        }
        .${id}::before,
        .${id}::after {
          content:  attr(data-text);
          position: absolute;
          inset:    0;
          pointer-events: none;
        }
        .${id}::before {
          color:     #c8102e;
          clip-path: polygon(0 0, 100% 0, 100% ${30 + intensity * 20}%, 0 ${30 + intensity * 20}%);
          animation: ${active ? `glitch-before-${id} ${0.3 + (1 - intensity) * 0.5}s steps(1) infinite` : "none"};
          opacity:   ${0.6 + intensity * 0.3};
        }
        .${id}::after {
          color:     #3b82f6;
          clip-path: polygon(0 ${60 - intensity * 20}%, 100% ${60 - intensity * 20}%, 100% 100%, 0 100%);
          animation: ${active ? `glitch-after-${id} ${0.4 + (1 - intensity) * 0.5}s steps(1) infinite` : "none"};
          opacity:   ${0.6 + intensity * 0.3};
        }
        @keyframes glitch-before-${id} {
          0%, 85%, 100% { transform: translate(0); filter: none; }
          86% { transform: translate(${-2 - intensity * 4}px, ${1 + intensity * 2}px); filter: hue-rotate(90deg); }
          88% { transform: translate(${2 + intensity * 3}px, ${-1}px); }
          90% { transform: translate(${-1}px, ${2}px); filter: hue-rotate(180deg); }
          92% { transform: translate(${3 + intensity * 3}px, 0); }
          94% { transform: translate(0); filter: none; }
        }
        @keyframes glitch-after-${id} {
          0%, 87%, 100% { transform: translate(0); filter: none; }
          88% { transform: translate(${2 + intensity * 4}px, ${-2}px); filter: hue-rotate(270deg); }
          90% { transform: translate(${-3 - intensity * 3}px, ${1}px); }
          92% { transform: translate(${1}px, ${-1}px); filter: hue-rotate(180deg); }
          94% { transform: translate(${-2}px, 0); }
          96% { transform: translate(0); filter: none; }
        }
      `}</style>
      <Tag
        className={`${id} ${className}`}
        data-text={text}
        style={{ color }}
      >
        {text}
      </Tag>
    </>
  );
}

// ---------------------------------------------------------------------------
// Scramble Glitch — character randomization
// ---------------------------------------------------------------------------

function ScrambleGlitch({
  text,
  color,
  intensity,
  active,
  className,
  Tag,
  durationMs,
  charSet = SCRAMBLE_CHARS,
}: {
  text:      string;
  color:     string;
  intensity: number;
  active:    boolean;
  className: string;
  Tag:       keyof JSX.IntrinsicElements;
  durationMs:number;
  charSet?:  string;
}) {
  const [displayed, setDisplayed] = useState(text);
  const frameRef                  = useRef<NodeJS.Timeout | null>(null);

  const scramble = useCallback(() => {
    const chars  = text.split("");
    const total  = Math.floor(durationMs / 50);
    let   step   = 0;

    const tick = () => {
      const progress = step / total;
      const resolved = Math.floor(progress * chars.length);

      const result = chars.map((char, i) => {
        if (char === " ") return " ";
        if (i < resolved) return char;
        // Probability of scrambling decreases with lower intensity
        if (Math.random() < 0.3 + intensity * 0.5) {
          return charSet[Math.floor(Math.random() * charSet.length)] ?? char;
        }
        return char;
      }).join("");

      setDisplayed(result);
      step++;

      if (step <= total) {
        frameRef.current = setTimeout(tick, 50);
      } else {
        setDisplayed(text);
      }
    };

    tick();
  }, [text, intensity, durationMs, charSet]);

  useEffect(() => {
    if (!active) {
      setDisplayed(text);
      return;
    }
    scramble();
    return () => {
      if (frameRef.current) clearTimeout(frameRef.current);
    };
  }, [active, scramble, text]);

  return (
    <Tag className={className} style={{ color, fontVariantNumeric: "tabular-nums" }}>
      {displayed}
    </Tag>
  );
}

// ---------------------------------------------------------------------------
// Flicker Glitch — rapid opacity oscillation
// ---------------------------------------------------------------------------

function FlickerGlitch({
  text,
  color,
  intensity,
  active,
  className,
  Tag,
}: {
  text:      string;
  color:     string;
  intensity: number;
  active:    boolean;
  className: string;
  Tag:       keyof JSX.IntrinsicElements;
}) {
  return (
    <motion.span
      className={className}
      style={{ color, display: "inline-block" }}
      animate={active ? {
        opacity: Array.from(
          { length: Math.floor(4 + intensity * 6) },
          () => 0.3 + Math.random() * 0.7
        ),
      } : { opacity: 1 }}
      transition={active ? {
        duration:   0.1 + (1 - intensity) * 0.3,
        repeat:     Infinity,
        ease:       "steps(1)",
      } : {}}
    >
      {text}
    </motion.span>
  );
}

// ---------------------------------------------------------------------------
// Matrix Glitch — katakana rain over the text
// ---------------------------------------------------------------------------

function MatrixGlitch({
  text,
  color,
  intensity,
  active,
  className,
  Tag,
}: {
  text:      string;
  color:     string;
  intensity: number;
  active:    boolean;
  className: string;
  Tag:       keyof JSX.IntrinsicElements;
}) {
  const [overlay, setOverlay] = useState("");
  const frameRef              = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!active) {
      setOverlay("");
      return;
    }

    const tick = () => {
      const katakana = Array.from({ length: text.length }, () =>
        Math.random() < 0.3 + intensity * 0.4
          ? KATAKANA_CHARS[Math.floor(Math.random() * KATAKANA_CHARS.length)]!
          : " "
      ).join("");
      setOverlay(katakana);
      frameRef.current = setTimeout(tick, 60 - intensity * 40);
    };

    tick();
    return () => { if (frameRef.current) clearTimeout(frameRef.current); };
  }, [active, text, intensity]);

  return (
    <Tag className={`${className} relative`} style={{ color }}>
      {text}
      {active && overlay && (
        <span
          className="absolute inset-0 pointer-events-none"
          style={{
            color:   `${color}66`,
            mixBlendMode: "screen",
          }}
          aria-hidden
        >
          {overlay}
        </span>
      )}
    </Tag>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function GlitchText({
  text,
  variant    = "css",
  trigger    = "hover",
  intensity  = 0.6,
  intervalMs = 4_000,
  durationMs = 600,
  active:    activeProp,
  color      = "#00ff00",
  className  = "",
  as:        Tag = "span",
  onGlitch,
}: GlitchTextProps) {
  const [active, setActive]   = useState(trigger === "always");
  const intervalRef           = useRef<NodeJS.Timeout | null>(null);

  // -------------------------------------------------------------------------
  // Trigger logic
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (trigger === "always") {
      setActive(true);
      return;
    }

    if (trigger === "interval") {
      const fire = () => {
        setActive(true);
        onGlitch?.();
        setTimeout(() => setActive(false), durationMs);
      };

      fire(); // Fire immediately on mount
      intervalRef.current = setInterval(fire, intervalMs);
      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    }

    if (trigger === "manual" && activeProp !== undefined) {
      setActive(activeProp);
      if (activeProp) onGlitch?.();
    }

    return undefined;
  }, [trigger, intervalMs, durationMs, activeProp, onGlitch]);

  // -------------------------------------------------------------------------
  // Hover handlers
  // -------------------------------------------------------------------------

  const handleMouseEnter = () => {
    if (trigger !== "hover") return;
    setActive(true);
    onGlitch?.();
  };

  const handleMouseLeave = () => {
    if (trigger !== "hover") return;
    setTimeout(() => setActive(false), durationMs * 0.3);
  };

  // -------------------------------------------------------------------------
  // Common wrapper props
  // -------------------------------------------------------------------------

  const wrapperProps = {
    onMouseEnter: handleMouseEnter,
    onMouseLeave: handleMouseLeave,
  };

  // -------------------------------------------------------------------------
  // Render variant
  // -------------------------------------------------------------------------

  if (variant === "css") {
    return (
      <span {...wrapperProps}>
        <CSSGlitch
          text={text}
          color={color}
          intensity={intensity}
          active={active}
          className={className}
          Tag={Tag}
        />
      </span>
    );
  }

  if (variant === "scramble") {
    return (
      <span {...wrapperProps}>
        <ScrambleGlitch
          text={text}
          color={color}
          intensity={intensity}
          active={active}
          className={className}
          Tag={Tag}
          durationMs={durationMs}
          charSet={SCRAMBLE_CHARS}
        />
      </span>
    );
  }

  if (variant === "aberration") {
    return (
      <span {...wrapperProps}>
        <ScrambleGlitch
          text={text}
          color={color}
          intensity={intensity}
          active={active}
          className={className}
          Tag={Tag}
          durationMs={durationMs}
          charSet={HEX_CHARS}
        />
      </span>
    );
  }

  if (variant === "flicker") {
    return (
      <span {...wrapperProps}>
        <FlickerGlitch
          text={text}
          color={color}
          intensity={intensity}
          active={active}
          className={className}
          Tag={Tag}
        />
      </span>
    );
  }

  if (variant === "matrix") {
    return (
      <span {...wrapperProps}>
        <MatrixGlitch
          text={text}
          color={color}
          intensity={intensity}
          active={active}
          className={className}
          Tag={Tag}
        />
      </span>
    );
  }

  // Fallback
  return (
    <Tag className={className} style={{ color }} {...wrapperProps}>
      {text}
    </Tag>
  );
}

// ---------------------------------------------------------------------------
// Preset exports — convenience wrappers for common use cases
// ---------------------------------------------------------------------------

/** Title glitch — CSS aberration, fires on hover */
export function GlitchTitle({
  text,
  className = "",
  color     = "#00ff00",
}: {
  text:       string;
  className?: string;
  color?:     string;
}) {
  return (
    <GlitchText
      text={text}
      variant="css"
      trigger="hover"
      intensity={0.7}
      durationMs={400}
      color={color}
      className={`font-pixel ${className}`}
      as="h1"
    />
  );
}

/** Terminal text — scramble, fires on interval */
export function GlitchTerminal({
  text,
  className = "",
  color     = "#00ff00",
}: {
  text:       string;
  className?: string;
  color?:     string;
}) {
  return (
    <GlitchText
      text={text}
      variant="scramble"
      trigger="interval"
      intensity={0.5}
      intervalMs={5_000}
      durationMs={800}
      color={color}
      className={`font-mono ${className}`}
    />
  );
}

/** SERN Alert — flicker, always active, red */
export function GlitchSERN({
  text,
  className = "",
}: {
  text:       string;
  className?: string;
}) {
  return (
    <GlitchText
      text={text}
      variant="flicker"
      trigger="always"
      intensity={0.8}
      color="#c8102e"
      className={`font-pixel ${className}`}
    />
  );
}

/** Divergence shift — matrix katakana overlay, manual trigger */
export function GlitchDivergence({
  text,
  active,
  className = "",
  color     = "#3b82f6",
}: {
  text:       string;
  active:     boolean;
  className?: string;
  color?:     string;
}) {
  return (
    <GlitchText
      text={text}
      variant="matrix"
      trigger="manual"
      active={active}
      intensity={0.9}
      color={color}
      className={`font-diverge ${className}`}
    />
  );
}

export default GlitchText;
"use client";

// =============================================================================
// src/components/ui/CRTEffect.tsx
// CRT Effect — Phosphor Monitor Simulation
// Configurable overlay with scanlines, vignette, flicker, glitch
// and screen curvature. Can be toggled by user preferences.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence }                  from "framer-motion";

import { DEFAULT_CRT_CONFIG }                        from "@/constants";
import type { CRTEffectConfig }                      from "@/types";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface CRTEffectProps {
  config?:   Partial<CRTEffectConfig>;
  /** Trigger a one-shot glitch burst (e.g. on world line shift) */
  glitchBurst?: boolean;
  /** Override z-index of the overlay stack */
  zIndex?:   number;
  children?: React.ReactNode;
  className?: string;
}

// ---------------------------------------------------------------------------
// Scanlines layer
// ---------------------------------------------------------------------------

function ScanlinesLayer({ intensity }: { intensity: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{
        zIndex: 9995,
        backgroundImage: `repeating-linear-gradient(
          0deg,
          transparent,
          transparent 2px,
          rgba(0, 0, 0, ${0.1 + intensity * 0.25}) 2px,
          rgba(0, 0, 0, ${0.1 + intensity * 0.25}) 4px
        )`,
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Vignette layer
// ---------------------------------------------------------------------------

function VignetteLayer({ intensity }: { intensity: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{
        zIndex: 9994,
        background: `radial-gradient(
          ellipse at center,
          transparent ${40 + (1 - intensity) * 20}%,
          rgba(0, 0, 0, ${0.3 + intensity * 0.5}) 100%
        )`,
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Flicker layer
// ---------------------------------------------------------------------------

function FlickerLayer({ intensity }: { intensity: number }) {
  const [opacity, setOpacity] = useState(1);

  useEffect(() => {
    let frame: number;

    const flicker = () => {
      // Random flicker with probability based on intensity
      const chance = intensity * 0.015;
      if (Math.random() < chance) {
        setOpacity(0.92 + Math.random() * 0.08);
        setTimeout(() => setOpacity(1), 40 + Math.random() * 60);
      }
      frame = requestAnimationFrame(flicker);
    };

    frame = requestAnimationFrame(flicker);
    return () => cancelAnimationFrame(frame);
  }, [intensity]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{
        zIndex:           9993,
        opacity,
        mixBlendMode:     "overlay",
        background:       "transparent",
        transition:       "opacity 30ms linear",
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Glitch layer — canvas-based horizontal slice corruption
// ---------------------------------------------------------------------------

function GlitchLayer({
  intensity,
  burst,
}: {
  intensity: number;
  burst:     boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef  = useRef<number>(0);
  const activeRef = useRef(burst);

  useEffect(() => {
    activeRef.current = burst;
  }, [burst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx    = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    let glitchTimer = 0;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const shouldGlitch = activeRef.current || Math.random() < intensity * 0.005;

      if (shouldGlitch) {
        const slices = activeRef.current
          ? 6 + Math.floor(Math.random() * 8)
          : 1 + Math.floor(Math.random() * 3);

        for (let i = 0; i < slices; i++) {
          const y      = Math.random() * canvas.height;
          const h      = 2 + Math.random() * (activeRef.current ? 20 : 6);
          const offset = (Math.random() - 0.5) * (activeRef.current ? 80 : 20);
          const alpha  = activeRef.current ? 0.15 + Math.random() * 0.3 : 0.08 + Math.random() * 0.1;

          // Color aberration slices
          const colors = [
            `rgba(255, 0, 0, ${alpha})`,
            `rgba(0, 255, 0, ${alpha * 0.5})`,
            `rgba(0, 0, 255, ${alpha})`,
          ];

          colors.forEach((color, ci) => {
            ctx.fillStyle = color;
            ctx.fillRect(offset + ci * 2, y, canvas.width, h);
          });
        }

        // Horizontal noise lines
        if (activeRef.current) {
          const noiseLines = Math.floor(Math.random() * 3);
          for (let n = 0; n < noiseLines; n++) {
            const y = Math.random() * canvas.height;
            ctx.fillStyle = `rgba(0, 255, 0, ${0.05 + Math.random() * 0.1})`;
            ctx.fillRect(0, y, canvas.width, 1);
          }
        }
      }

      frameRef.current = requestAnimationFrame(draw);
    };

    frameRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener("resize", resize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{ zIndex: 9992, mixBlendMode: "screen" }}
    />
  );
}

// ---------------------------------------------------------------------------
// Curvature simulation — CSS perspective distortion
// ---------------------------------------------------------------------------

function CurvatureWrapper({
  children,
  intensity,
}: {
  children:  React.ReactNode;
  intensity: number;
}) {
  return (
    <div
      style={{
        perspective:        `${2000 - intensity * 500}px`,
        perspectiveOrigin:  "50% 50%",
      }}
    >
      <div
        style={{
          transform:    `rotateX(${intensity * 0.8}deg) scaleY(${1 - intensity * 0.005})`,
          borderRadius: `${intensity * 12}px`,
          overflow:     "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Phosphor glow — subtle green tint on white elements
// ---------------------------------------------------------------------------

function PhosphorGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{
        zIndex:      9991,
        background:  "transparent",
        mixBlendMode:"multiply",
        // Subtle phosphor green tint
        boxShadow:   "inset 0 0 100px rgba(0, 255, 0, 0.03)",
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Power-on animation
// ---------------------------------------------------------------------------

export function CRTPowerOn({
  onComplete,
}: {
  onComplete: () => void;
}) {
  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 bg-black z-[9999] flex items-center justify-center"
        initial={{ scaleY: 1 }}
        animate={{ scaleY: [1, 0.01, 0.01, 1] }}
        exit={{ opacity: 0 }}
        transition={{
          duration: 0.8,
          times:    [0, 0.2, 0.5, 1],
          ease:     "easeInOut",
        }}
        onAnimationComplete={onComplete}
      >
        {/* Horizontal white line (CRT beam) */}
        <motion.div
          className="w-full h-0.5 bg-white"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 1, opacity: [1, 1, 0] }}
          transition={{ duration: 0.6, delay: 0.1 }}
          style={{ boxShadow: "0 0 20px white, 0 0 40px rgba(0,255,0,0.5)" }}
        />
      </motion.div>
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Power-off animation
// ---------------------------------------------------------------------------

export function CRTPowerOff() {
  return (
    <motion.div
      className="fixed inset-0 bg-black z-[9999]"
      initial={{ scaleY: 0 }}
      animate={{ scaleY: [0, 0.01, 1] }}
      transition={{
        duration: 0.5,
        times:    [0, 0.3, 1],
        ease:     "easeIn",
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CRTEffect({
  config:      configProp,
  glitchBurst = false,
  children,
  className   = "",
}: CRTEffectProps) {
  const config: CRTEffectConfig = {
    ...DEFAULT_CRT_CONFIG,
    ...configProp,
  };

  const { scanlines, flicker, glitch, vignette, curvature, intensity } = config;

  // Burst auto-clears after 800ms
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    if (glitchBurst) {
      setBurst(true);
      const id = setTimeout(() => setBurst(false), 800);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [glitchBurst]);

  const content = (
    <div className={`relative ${className}`}>
      {children}

      {/* Phosphor always on */}
      <PhosphorGlow />

      {/* Configurable layers */}
      {scanlines && <ScanlinesLayer intensity={intensity} />}
      {vignette  && <VignetteLayer  intensity={intensity} />}
      {flicker   && <FlickerLayer   intensity={intensity} />}
      {(glitch || burst) && (
        <GlitchLayer intensity={intensity} burst={burst} />
      )}
    </div>
  );

  if (curvature) {
    return <CurvatureWrapper intensity={intensity}>{content}</CurvatureWrapper>;
  }

  return content;
}

// ---------------------------------------------------------------------------
// Hook — convenience wrapper to use CRT config from store or props
// ---------------------------------------------------------------------------

export function useCRTConfig(overrides?: Partial<CRTEffectConfig>): CRTEffectConfig {
  return { ...DEFAULT_CRT_CONFIG, ...overrides };
}

// ---------------------------------------------------------------------------
// Standalone overlay — fixed to the viewport, no children required.
// Drop this into a layout to apply CRT globally.
// ---------------------------------------------------------------------------

export function CRTOverlay({
  config,
  glitchBurst = false,
}: {
  config?:      Partial<CRTEffectConfig>;
  glitchBurst?: boolean;
}) {
  const cfg: CRTEffectConfig = { ...DEFAULT_CRT_CONFIG, ...config };
  const [burst, setBurst]    = useState(false);

  useEffect(() => {
    if (glitchBurst) {
      setBurst(true);
      const id = setTimeout(() => setBurst(false), 800);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [glitchBurst]);

  return (
    <>
      <PhosphorGlow />
      {cfg.scanlines && <ScanlinesLayer intensity={cfg.intensity} />}
      {cfg.vignette  && <VignetteLayer  intensity={cfg.intensity} />}
      {cfg.flicker   && <FlickerLayer   intensity={cfg.intensity} />}
      {(cfg.glitch || burst) && (
        <GlitchLayer intensity={cfg.intensity} burst={burst} />
      )}
    </>
  );
}

export default CRTEffect;
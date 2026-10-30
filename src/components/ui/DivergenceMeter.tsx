"use client";

// =============================================================================
// src/components/ui/DivergenceMeter.tsx
// Divergence Meter — Future Gadget #6
// Animated real-time display of the current world line divergence value.
// Supports multiple sizes, live Socket.io updates and attractor field colors.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence }     from "framer-motion";
import { useSession }                  from "next-auth/react";

import { connectSocket }    from "@/lib/socket";
import type { DivergenceUpdatePayload } from "@/lib/socket";
import { DIVERGENCE }                  from "@/constants";
import { getDivergenceColor, getDivergenceLabel } from "@/constants";
import type { DivergenceLabel }        from "@/types";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface DivergenceMeterProps {
  /** Initial divergence value. Falls back to env default. */
  initialValue?:  number;
  /** Component size variant */
  size?:          "xs" | "sm" | "md" | "lg" | "xl";
  /** Show the attractor field label below the value */
  showLabel?:     boolean;
  /** Show delta indicator when value shifts */
  showDelta?:     boolean;
  /** Show the "DIVERGENCE METER" title above */
  showTitle?:     boolean;
  /** Show border / card wrapper */
  showBorder?:    boolean;
  /** Subscribe to live Socket.io updates */
  liveUpdates?:   boolean;
  /** Additional className */
  className?:     string;
  /** Callback fired on each divergence update */
  onUpdate?:      (value: number, delta: number) => void;
}

// ---------------------------------------------------------------------------
// Size config
// ---------------------------------------------------------------------------

const SIZE_CONFIG = {
  xs: {
    digits:    "text-lg",
    percent:   "text-xs",
    label:     "text-[8px]",
    title:     "text-[7px]",
    padding:   "px-3 py-1.5",
    gap:       "gap-1",
    deltaSize: "text-[9px]",
  },
  sm: {
    digits:    "text-2xl",
    percent:   "text-sm",
    label:     "text-[9px]",
    title:     "text-[8px]",
    padding:   "px-4 py-2",
    gap:       "gap-1.5",
    deltaSize: "text-[10px]",
  },
  md: {
    digits:    "text-4xl",
    percent:   "text-lg",
    label:     "text-xs",
    title:     "text-[9px]",
    padding:   "px-6 py-3",
    gap:       "gap-2",
    deltaSize: "text-xs",
  },
  lg: {
    digits:    "text-6xl",
    percent:   "text-2xl",
    label:     "text-sm",
    title:     "text-[10px]",
    padding:   "px-8 py-4",
    gap:       "gap-3",
    deltaSize: "text-sm",
  },
  xl: {
    digits:    "text-8xl",
    percent:   "text-3xl",
    label:     "text-base",
    title:     "text-xs",
    padding:   "px-10 py-6",
    gap:       "gap-4",
    deltaSize: "text-base",
  },
} as const;

// ---------------------------------------------------------------------------
// Single animated digit
// ---------------------------------------------------------------------------

function AnimatedDigit({
  value,
  color,
  className,
}: {
  value:     string;
  color:     string;
  className: string;
}) {
  const [prev, setPrev]   = useState(value);
  const [anim, setAnim]   = useState(false);
  const isNumeric = /^\d$/.test(value);

  useEffect(() => {
    if (value !== prev && isNumeric) {
      setAnim(true);
      const id = setTimeout(() => {
        setPrev(value);
        setAnim(false);
      }, 120);
      return () => clearTimeout(id);
    }
    setPrev(value);
    return undefined;
  }, [value, prev, isNumeric]);

  if (!isNumeric) {
    // Separator (dot or %)
    return (
      <span
        className={`${className} tabular-nums font-diverge`}
        style={{ color, opacity: 0.7 }}
      >
        {value}
      </span>
    );
  }

  return (
    <span
      className={`${className} tabular-nums font-diverge relative inline-block overflow-hidden`}
      style={{ color, lineHeight: 1 }}
    >
      <motion.span
        key={value}
        className="block"
        initial={anim ? { y: "-60%", opacity: 0 } : false}
        animate={{ y: "0%", opacity: 1 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        style={{
          textShadow: `0 0 15px ${color}88, 0 0 30px ${color}44`,
        }}
      >
        {value}
      </motion.span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Attractor field pill
// ---------------------------------------------------------------------------

const ATTRACTOR_CONFIG: Record<DivergenceLabel, { label: string; pulse: boolean }> = {
  ALPHA_ATTRACTOR:  { label: "α ATTRACTOR FIELD",  pulse: false },
  BETA_ATTRACTOR:   { label: "β ATTRACTOR FIELD",  pulse: true  },
  STEINS_GATE:      { label: "✦ STEINS;GATE",       pulse: true  },
  DIVERGENCE_POINT: { label: "⟳ DIVERGENCE POINT",  pulse: false },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DivergenceMeter({
  initialValue = DIVERGENCE.INITIAL,
  size         = "md",
  showLabel    = true,
  showDelta    = true,
  showTitle    = true,
  showBorder   = true,
  liveUpdates  = true,
  className    = "",
  onUpdate,
}: DivergenceMeterProps) {
  const { data: session, status } = useSession();
  const [value, setValue]         = useState(initialValue);
  const [delta, setDelta]         = useState<number | null>(null);
  const [shifting, setShifting]   = useState(false);
  const prevRef                   = useRef(initialValue);
  const deltaTimerRef             = useRef<NodeJS.Timeout | null>(null);

  // -------------------------------------------------------------------------
  // Fetch initial value from API
  // -------------------------------------------------------------------------

  useEffect(() => {
    const fetchDiv = async () => {
      try {
        const res  = await fetch("/api/divergence");
        const data = await res.json() as { data: { value: number } };
        setValue(data.data.value);
        prevRef.current = data.data.value;
      } catch { /* use initialValue */ }
    };
    void fetchDiv();
  }, []);

  // -------------------------------------------------------------------------
  // Live Socket.io updates
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!liveUpdates || status !== "authenticated" || !session) return;

    const socket = connectSocket(session.user.memberId);

    const handleUpdate = (payload: DivergenceUpdatePayload) => {
      const d = payload.delta;

      setValue(payload.current);
      setDelta(d);
      setShifting(true);
      prevRef.current = payload.current;

      onUpdate?.(payload.current, d);

      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
      deltaTimerRef.current = setTimeout(() => {
        setDelta(null);
        setShifting(false);
      }, 2_500);
    };

    socket.on("divergence:update", handleUpdate);
    return () => { socket.off("divergence:update", handleUpdate); };
  }, [liveUpdates, status, session, onUpdate]);

  // -------------------------------------------------------------------------
  // Cleanup
  // -------------------------------------------------------------------------

  useEffect(() => {
    return () => {
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
    };
  }, []);

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const color    = getDivergenceColor(value);
  const label    = getDivergenceLabel(value);
  const cfg      = SIZE_CONFIG[size];
  const attractor = ATTRACTOR_CONFIG[label];

  // Format: 1.048596 → ["1", ".", "0", "4", "8", "5", "9", "6"]
  const formatted = value.toFixed(DIVERGENCE.PRECISION);
  const chars     = formatted.split("");

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const inner = (
    <div className={`flex flex-col items-center ${cfg.gap} ${cfg.padding}`}>

      {/* Title */}
      {showTitle && (
        <p
          className={`font-pixel tracking-[0.3em] ${cfg.title} uppercase`}
          style={{ color: `${color}88` }}
        >
          DIVERGENCE METER
        </p>
      )}

      {/* Digit display */}
      <div className="relative flex items-center">

        {/* Shifting background pulse */}
        <AnimatePresence>
          {shifting && (
            <motion.div
              className="absolute inset-0 rounded"
              style={{ background: `${color}08` }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{    opacity: 0 }}
              transition={{ duration: 0.4 }}
            />
          )}
        </AnimatePresence>

        {/* Digits */}
        <div className="flex items-center relative z-10">
          {chars.map((char, i) => (
            <AnimatedDigit
              key={i}
              value={char}
              color={color}
              className={char === "." ? `${cfg.percent} mx-0.5` : cfg.digits}
            />
          ))}
          <span
            className={`${cfg.percent} font-diverge ml-1 opacity-80`}
            style={{
              color,
              textShadow: `0 0 10px ${color}66`,
            }}
          >
            %
          </span>
        </div>
      </div>

      {/* Delta indicator */}
      {showDelta && (
        <AnimatePresence>
          {delta !== null && (
            <motion.div
              className="flex items-center gap-1"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{    opacity: 0, y:  4 }}
              transition={{ duration: 0.2 }}
            >
              <span
                className={`font-mono ${cfg.deltaSize} tabular-nums`}
                style={{
                  color: delta > 0 ? "#00ff00" : "#c8102e",
                  textShadow: `0 0 8px ${delta > 0 ? "#00ff0066" : "#c8102e66"}`,
                }}
              >
                {delta > 0 ? "▲ +" : "▼ "}
                {delta.toFixed(DIVERGENCE.PRECISION)}%
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Attractor field label */}
      {showLabel && (
        <motion.p
          className={`font-pixel tracking-widest ${cfg.label} text-center`}
          style={{ color }}
          animate={attractor.pulse
            ? { opacity: [1, 0.5, 1] }
            : { opacity: 1 }
          }
          transition={attractor.pulse
            ? { duration: 1.5, repeat: Infinity }
            : {}
          }
        >
          {attractor.label}
        </motion.p>
      )}
    </div>
  );

  if (!showBorder) return <div className={className}>{inner}</div>;

  return (
    <motion.div
      className={`relative inline-flex ${className}`}
      animate={shifting
        ? {
            boxShadow: [
              `0 0 10px ${color}33`,
              `0 0 30px ${color}66`,
              `0 0 10px ${color}33`,
            ],
          }
        : { boxShadow: `0 0 8px ${color}22` }
      }
      transition={{ duration: 0.8, repeat: shifting ? Infinity : 0 }}
      style={{
        border:     `1px solid ${color}44`,
        background: `${color}05`,
      }}
    >
      {/* CRT inner scanlines */}
      <div className="absolute inset-0 bg-scanlines opacity-15 pointer-events-none" />

      {/* Corner decorations */}
      {["top-0 left-0", "top-0 right-0", "bottom-0 left-0", "bottom-0 right-0"].map((pos) => (
        <span
          key={pos}
          className={`absolute ${pos} w-2 h-2 border`}
          style={{
            borderColor: `${color}66`,
            borderWidth:  "1px",
          }}
        />
      ))}

      {inner}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Compact inline variant — for headers and sidebars
// ---------------------------------------------------------------------------

export function DivergenceMeterInline({
  value,
  className = "",
}: {
  value:     number;
  className?: string;
}) {
  const color = getDivergenceColor(value);

  return (
    <span
      className={`font-diverge tabular-nums tracking-wider ${className}`}
      style={{
        color,
        textShadow: `0 0 8px ${color}66`,
      }}
    >
      {value.toFixed(DIVERGENCE.PRECISION)}
      <span className="text-[0.6em] ml-0.5 opacity-70">%</span>
    </span>
  );
}

export default DivergenceMeter;
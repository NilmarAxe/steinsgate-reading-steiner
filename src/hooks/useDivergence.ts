"use client";

// =============================================================================
// src/hooks/useDivergence.ts
// useDivergence — World Line Divergence Hook
// Manages the current divergence value, listens for live Socket.io updates,
// tracks history, detects attractor fields and provides display utilities.
// El Psy Kongroo.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession }                               from "next-auth/react";

import { connectSocket, getSocket }                 from "@/lib/socket";
import type { DivergenceUpdatePayload }             from "@/lib/socket";
import { DIVERGENCE }                               from "@/constants";
import { getDivergenceColor, getDivergenceLabel }   from "@/constants";
import type {
  DivergenceHistory,
  DivergenceLabel,
  DivergenceReading,
  DivergenceState,
}                                                   from "@/types";

// ---------------------------------------------------------------------------
// Hook options
// ---------------------------------------------------------------------------

export interface UseDivergenceOptions {
  /** Subscribe to live Socket.io updates (default: true) */
  liveUpdates?:   boolean;
  /** How many history entries to keep (default: 50) */
  historyLimit?:  number;
  /** Called on every divergence update */
  onUpdate?:      (payload: DivergenceUpdatePayload) => void;
  /** Called when the attractor field changes */
  onFieldChange?: (newLabel: DivergenceLabel, prevLabel: DivergenceLabel) => void;
  /** Called when Steins;Gate divergence is reached */
  onSteinsGate?:  () => void;
}

// ---------------------------------------------------------------------------
// Return type
// ---------------------------------------------------------------------------

export interface UseDivergenceReturn {
  // --- State ---
  /** Current divergence value (0.000000 – 9.999999) */
  value:          number;
  /** Previous divergence value before last shift */
  previous:       number | null;
  /** Whether a shift is currently in progress */
  isShifting:     boolean;
  /** Most recent delta (positive = toward Steins;Gate or Beta, negative = toward Alpha) */
  lastDelta:      number | null;
  /** Full history of recent shifts */
  history:        DivergenceHistory[];

  // --- Derived display ---
  /** Rich reading object with label, color and flags */
  reading:        DivergenceReading;
  /** Formatted string e.g. "1.048596" */
  formatted:      string;
  /** Hex color for current field */
  color:          string;
  /** Attractor field label */
  label:          DivergenceLabel;
  /** True if currently in the Alpha Attractor Field (<1.000000) */
  isAlpha:        boolean;
  /** True if currently in the Beta Attractor Field (≥1.000000) */
  isBeta:         boolean;
  /** True if exactly at Steins;Gate (1.048596) */
  isSteinsGate:   boolean;
  /** Distance to Steins;Gate */
  distanceToSG:   number;

  // --- Actions ---
  /** Manually set the divergence (does not call API — for local simulation) */
  setDivergence:  (value: number) => void;
  /** Animate from current to a target value */
  animateTo:      (target: number, durationMs?: number) => Promise<void>;
  /** Clear history */
  clearHistory:   () => void;
  /** Refresh from API */
  refresh:        () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useDivergence(
  options: UseDivergenceOptions = {}
): UseDivergenceReturn {
  const {
    liveUpdates   = true,
    historyLimit  = 50,
    onUpdate,
    onFieldChange,
    onSteinsGate,
  } = options;

  const { data: session, status } = useSession();

  const [state, setState] = useState<DivergenceState>({
    current:    DIVERGENCE.INITIAL,
    previous:   null,
    history:    [],
    isShifting: false,
  });

  const [lastDelta, setLastDelta]   = useState<number | null>(null);
  const prevLabelRef                = useRef<DivergenceLabel | null>(null);
  const shiftTimerRef               = useRef<NodeJS.Timeout | null>(null);
  const animFrameRef                = useRef<NodeJS.Timeout | null>(null);

  // -------------------------------------------------------------------------
  // Fetch initial value
  // -------------------------------------------------------------------------

  const refresh = useCallback(async () => {
    try {
      const res  = await fetch("/api/divergence");
      const data = await res.json() as { data: { value: number } };
      setState((s) => ({
        ...s,
        current: data.data.value,
      }));
    } catch {
      // Keep current value on error
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // -------------------------------------------------------------------------
  // Apply a divergence update to state + fire callbacks
  // -------------------------------------------------------------------------

  const applyUpdate = useCallback(
    (newValue: number, delta: number, triggeredBy?: DivergenceUpdatePayload["triggeredBy"]) => {
      const newLabel = getDivergenceLabel(newValue);

      // Fire attractor field change callback
      if (prevLabelRef.current && prevLabelRef.current !== newLabel) {
        onFieldChange?.(newLabel, prevLabelRef.current);
      }
      prevLabelRef.current = newLabel;

      // Fire Steins;Gate callback
      if (newLabel === "STEINS_GATE") {
        onSteinsGate?.();
      }

      setState((s) => {
        const entry: DivergenceHistory = {
          value:     newValue,
          delta,
          timestamp: new Date().toISOString(),
          triggeredBy,
        };

        const history = [entry, ...s.history].slice(0, historyLimit);

        return {
          current:    newValue,
          previous:   s.current,
          history,
          isShifting: true,
        };
      });

      setLastDelta(delta);

      // Clear shifting flag after 2.5s
      if (shiftTimerRef.current) clearTimeout(shiftTimerRef.current);
      shiftTimerRef.current = setTimeout(() => {
        setState((s) => ({ ...s, isShifting: false }));
        setLastDelta(null);
      }, 2_500);
    },
    [historyLimit, onFieldChange, onSteinsGate]
  );

  // -------------------------------------------------------------------------
  // Socket.io live updates
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!liveUpdates || status !== "authenticated" || !session) return;

    const socket = connectSocket(session.user.memberId);

    const handleUpdate = (payload: DivergenceUpdatePayload) => {
      applyUpdate(payload.current, payload.delta, payload.triggeredBy);
      onUpdate?.(payload);
    };

    socket.on("divergence:update", handleUpdate);

    return () => {
      socket.off("divergence:update", handleUpdate);
    };
  }, [liveUpdates, status, session, applyUpdate, onUpdate]);

  // -------------------------------------------------------------------------
  // Cleanup timers
  // -------------------------------------------------------------------------

  useEffect(() => {
    return () => {
      if (shiftTimerRef.current) clearTimeout(shiftTimerRef.current);
      if (animFrameRef.current)  clearTimeout(animFrameRef.current);
    };
  }, []);

  // -------------------------------------------------------------------------
  // Manual setter
  // -------------------------------------------------------------------------

  const setDivergence = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(DIVERGENCE.MAX, value));
    applyUpdate(clamped, clamped - state.current);
  }, [applyUpdate, state.current]);

  // -------------------------------------------------------------------------
  // Animate to target value
  // -------------------------------------------------------------------------

  const animateTo = useCallback(
    (target: number, durationMs = 1_200): Promise<void> => {
      return new Promise((resolve) => {
        const steps    = 60;
        const stepTime = durationMs / steps;
        const start    = state.current;
        const delta    = (target - start) / steps;
        let   step     = 0;

        const tick = () => {
          step++;
          const next = parseFloat((start + delta * step).toFixed(6));

          setState((s) => ({
            ...s,
            current:    next,
            previous:   s.current,
            isShifting: true,
          }));

          setLastDelta(parseFloat(delta.toFixed(6)));

          if (step < steps) {
            animFrameRef.current = setTimeout(tick, stepTime);
          } else {
            // Final step — fire full applyUpdate for callbacks + history
            applyUpdate(target, target - start);
            resolve();
          }
        };

        tick();
      });
    },
    [state.current, applyUpdate]
  );

  // -------------------------------------------------------------------------
  // Clear history
  // -------------------------------------------------------------------------

  const clearHistory = useCallback(() => {
    setState((s) => ({ ...s, history: [] }));
  }, []);

  // -------------------------------------------------------------------------
  // Derived values
  // -------------------------------------------------------------------------

  const { current, previous, history, isShifting } = state;

  const color    = getDivergenceColor(current);
  const label    = getDivergenceLabel(current);
  const formatted = current.toFixed(DIVERGENCE.PRECISION);

  const isSteinsGate  = label === "STEINS_GATE";
  const isAlpha       = label === "ALPHA_ATTRACTOR";
  const isBeta        = label === "BETA_ATTRACTOR";
  const distanceToSG  = parseFloat(
    Math.abs(current - DIVERGENCE.STEINS_GATE).toFixed(DIVERGENCE.PRECISION)
  );
  const isAttractor   = isAlpha || isBeta || isSteinsGate;

  const reading: DivergenceReading = {
    value:     current,
    formatted,
    label,
    color,
    isAttractor,
  };

  // -------------------------------------------------------------------------
  // Return
  // -------------------------------------------------------------------------

  return {
    // State
    value:        current,
    previous,
    isShifting,
    lastDelta,
    history,

    // Display
    reading,
    formatted,
    color,
    label,
    isAlpha,
    isBeta,
    isSteinsGate,
    distanceToSG,

    // Actions
    setDivergence,
    animateTo,
    clearHistory,
    refresh,
  };
}

// ---------------------------------------------------------------------------
// Simplified hook — just the value and color, no callbacks
// ---------------------------------------------------------------------------

export function useDivergenceValue(): {
  value:     number;
  color:     string;
  label:     DivergenceLabel;
  formatted: string;
} {
  const { value, color, label, formatted } = useDivergence({
    liveUpdates: true,
    historyLimit: 5,
  });
  return { value, color, label, formatted };
}

// ---------------------------------------------------------------------------
// Attractor field hook — fires only on field transitions
// ---------------------------------------------------------------------------

export function useAttractorField(
  onFieldChange?: (field: DivergenceLabel, prev: DivergenceLabel) => void,
  onSteinsGate?:  () => void
): DivergenceLabel {
  const { label } = useDivergence({
    liveUpdates:   true,
    historyLimit:  10,
    onFieldChange,
    onSteinsGate,
  });
  return label;
}

export default useDivergence;
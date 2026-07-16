"use client";

// =============================================================================
// src/components/features/MicrowaveInterface.tsx
// Microwave Interface — Future Gadget #8 (Embeddable)
// Reusable Phone Microwave component for modals, sidebars and panels.
// More focused than the full page — handles one transmission at a time.
// El Psy Kongroo.
// =============================================================================

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import { motion, AnimatePresence }  from "framer-motion";
import { useSound }                 from "use-sound";
import {
  Zap,
  Clock,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  Phone,
}                                   from "lucide-react";

import { MICROWAVE, DIVERGENCE, SOUNDS } from "@/constants";
import { getDivergenceColor }            from "@/constants";
import type { MicrowaveSimulation }      from "@/types";

// ---------------------------------------------------------------------------
// Props / handle
// ---------------------------------------------------------------------------

export interface MicrowaveInterfaceProps {
  /** Current world line divergence */
  currentDivergence?: number;
  /** Pre-set target date (ISO) */
  defaultTargetDate?: string;
  /** Pre-set target time (HH:MM:SS) */
  defaultTargetTime?: string;
  /** Compact mode — smaller display */
  compact?:           boolean;
  /** Called when transmission succeeds */
  onSuccess?:         (newDivergence: number, dmailId: string) => void;
  /** Called when transmission fails */
  onError?:           (message: string) => void;
  className?:         string;
}

export interface MicrowaveInterfaceHandle {
  /** Programmatically trigger transmission */
  transmit: () => Promise<void>;
  /** Reset to idle state */
  reset:    () => void;
  /** Get current simulation state */
  getState: () => MicrowaveSimulation;
}

// ---------------------------------------------------------------------------
// Idle state
// ---------------------------------------------------------------------------

const makeIdleState = (
  targetDate?: string,
  targetTime?: string
): MicrowaveSimulation => ({
  targetTime:      targetTime ?? "00:00:30",
  targetDate:      targetDate ?? new Date().toISOString().split("T")[0]!,
  gelBanana:       false,
  divergenceShift: DIVERGENCE.DEFAULT_SHIFT,
  status:          "IDLE",
  progress:        0,
});

// ---------------------------------------------------------------------------
// LCD digit
// ---------------------------------------------------------------------------

function LCDChar({
  char,
  color,
  size,
}: {
  char:  string;
  color: string;
  size:  "sm" | "md" | "lg";
}) {
  const sizeClasses = {
    sm: "text-2xl",
    md: "text-4xl",
    lg: "text-6xl",
  };

  return (
    <span
      className={`font-diverge tabular-nums leading-none ${sizeClasses[size]}`}
      style={{
        color,
        textShadow: `0 0 8px ${color}88, 0 0 16px ${color}44`,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {char}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Progress arc — SVG circular progress
// ---------------------------------------------------------------------------

function ProgressArc({
  progress,
  color,
  size = 80,
}: {
  progress: number;
  color:    string;
  size?:    number;
}) {
  const r          = (size - 8) / 2;
  const cx         = size / 2;
  const circumference = 2 * Math.PI * r;
  const offset     = circumference - (progress / 100) * circumference;

  return (
    <svg width={size} height={size} className="absolute inset-0 m-auto -rotate-90">
      {/* Background ring */}
      <circle
        cx={cx} cy={cx} r={r}
        fill="none"
        stroke="#1a1a1a"
        strokeWidth={3}
      />
      {/* Progress ring */}
      <motion.circle
        cx={cx} cy={cx} r={r}
        fill="none"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={circumference}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.15, ease: "linear" }}
        style={{ filter: `drop-shadow(0 0 4px ${color}88)` }}
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Gel banana indicator
// ---------------------------------------------------------------------------

function GelBananaSlot({
  inserted,
  onToggle,
  disabled,
  compact,
}: {
  inserted: boolean;
  onToggle: () => void;
  disabled: boolean;
  compact:  boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={`
        flex items-center gap-2 border transition-all duration-200
        ${compact ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-sm"}
        ${disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}
      `}
      style={{
        borderColor: inserted ? "rgba(0,255,0,0.4)" : "#222",
        background:  inserted ? "rgba(0,255,0,0.06)" : "transparent",
      }}
      whileTap={disabled ? {} : { scale: 0.97 }}
    >
      <motion.span
        className="text-lg"
        animate={inserted
          ? { rotate: [0, -10, 10, 0], scale: [1, 1.1, 1] }
          : { rotate: 0, scale: 1 }
        }
        transition={{ duration: 0.3 }}
      >
        🍌
      </motion.span>
      <div className="text-left">
        <p
          className={`font-pixel ${compact ? "text-[8px]" : "text-[9px]"} tracking-widest leading-tight`}
          style={{ color: inserted ? "#00ff00" : "#555" }}
        >
          {inserted ? "INSERTED" : "GEL-BANANA"}
        </p>
        {!compact && (
          <p className="font-mono text-[9px] text-crt-700">
            {inserted ? "Temporal catalyst ready" : "Required for transmission"}
          </p>
        )}
      </div>
      {/* Status dot */}
      <div
        className="ml-auto w-2 h-2 rounded-full transition-all"
        style={{
          background: inserted ? "#00ff00" : "#333",
          boxShadow:  inserted ? "0 0 6px #00ff00" : "none",
        }}
      />
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// Status display
// ---------------------------------------------------------------------------

function StatusBadge({
  status,
  compact,
}: {
  status:  MicrowaveSimulation["status"];
  compact: boolean;
}) {
  const config = {
    IDLE:     { color: "#555",    label: "IDLE",     icon: <Clock      className="w-3 h-3" /> },
    HEATING:  { color: "#00ff00", label: "HEATING",  icon: <Zap        className="w-3 h-3" /> },
    SENDING:  { color: "#3b82f6", label: "SENDING",  icon: <Phone      className="w-3 h-3" /> },
    SUCCESS:  { color: "#ffcc00", label: "SUCCESS",  icon: <CheckCircle className="w-3 h-3" /> },
    FAILED:   { color: "#c8102e", label: "FAILED",   icon: <AlertTriangle className="w-3 h-3" /> },
  };
  const c = config[status];

  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-1 border ${compact ? "text-[9px]" : "text-[10px]"}`}
      style={{ borderColor: `${c.color}44`, color: c.color }}
    >
      <motion.span
        animate={status === "HEATING" || status === "SENDING"
          ? { opacity: [1, 0.4, 1] }
          : { opacity: 1 }
        }
        transition={{ duration: 0.8, repeat: Infinity }}
      >
        {c.icon}
      </motion.span>
      <span className="font-pixel tracking-widest">{c.label}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export const MicrowaveInterface = forwardRef<
  MicrowaveInterfaceHandle,
  MicrowaveInterfaceProps
>(function MicrowaveInterface(
  {
    currentDivergence  = DIVERGENCE.INITIAL,
    defaultTargetDate,
    defaultTargetTime,
    compact            = false,
    onSuccess,
    onError,
    className          = "",
  },
  ref
) {
  const [sim, setSim]               = useState<MicrowaveSimulation>(
    makeIdleState(defaultTargetDate, defaultTargetTime)
  );
  const [cooldown, setCooldown]     = useState(false);
  const [cooldownSecs, setCooldownSecs] = useState(0);
  const [log, setLog]               = useState<string[]>([]);

  const intervalRef    = useRef<NodeJS.Timeout | null>(null);
  const cooldownRef    = useRef<NodeJS.Timeout | null>(null);
  const transmittingRef = useRef(false);

  const [playHum]   = useSound(SOUNDS.MICROWAVE_HUM,  { volume: 0.3 });
  const [playDing]  = useSound(SOUNDS.MICROWAVE_DING, { volume: 0.6 });
  const [playSend]  = useSound(SOUNDS.DMAIL_SEND,     { volume: 0.5 });
  const [playAlert] = useSound(SOUNDS.SERN_ALERT,     { volume: 0.4 });

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------

  const addLog = (line: string) =>
    setLog((prev) => [...prev.slice(-9), line]);

  function secondsToTime(s: number): string {
    const h   = Math.floor(s / 3600);
    const m   = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return [h, m, sec].map((v) => String(v).padStart(2, "0")).join(":");
  }

  function timeToSeconds(t: string): number {
    const parts = t.split(":").map(Number);
    return (parts[0]! * 3600) + (parts[1]! * 60) + (parts[2]! ?? 0);
  }

  const adjustTime = (delta: number) => {
    if (sim.status !== "IDLE") return;
    const current = timeToSeconds(sim.targetTime);
    const next    = Math.max(1, Math.min(3599, current + delta));
    setSim((s) => ({ ...s, targetTime: secondsToTime(next) }));
  };

  // -----------------------------------------------------------------------
  // Transmission sequence
  // -----------------------------------------------------------------------

  const transmit = useCallback(async () => {
    if (transmittingRef.current || cooldown || sim.status !== "IDLE") return;

    if (!sim.gelBanana) {
      addLog("✕ Gel-banana not detected");
      setSim((s) => ({ ...s, status: "FAILED" }));
      playAlert();
      setTimeout(() => setSim((s) => ({ ...s, status: "IDLE" })), 2_000);
      return;
    }

    transmittingRef.current = true;
    addLog("▶ Initiating sequence...");
    addLog(`→ Target: ${sim.targetDate} ${sim.targetTime}`);

    // Phase 1 — HEATING
    setSim((s) => ({ ...s, status: "HEATING", progress: 0 }));
    playHum();

    await new Promise<void>((resolve) => {
      let p = 0;
      const id = setInterval(() => {
        p += 100 / (MICROWAVE.HEAT_DURATION / 100);
        setSim((s) => ({ ...s, progress: Math.min(p, 50) }));
        if (p >= 50) { clearInterval(id); resolve(); }
      }, 100);
      intervalRef.current = id;
    });

    addLog("✓ Heating complete");
    addLog("▶ Engaging D-Mail protocol...");

    // Phase 2 — SENDING
    setSim((s) => ({ ...s, status: "SENDING", progress: 50 }));
    playSend();

    let progress = 50;
    const sendId = setInterval(() => {
      progress += 50 / (MICROWAVE.SEND_DURATION / 100);
      setSim((s) => ({ ...s, progress: Math.min(progress, 100) }));
      if (progress >= 100) clearInterval(sendId);
    }, 100);

    try {
      const res = await fetch("/api/dmail", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          subject:         `[FG#8] ${sim.targetDate} ${sim.targetTime}`,
          content:         `Transmitted via Phone Microwave at ${new Date().toISOString()}. Target: ${sim.targetDate}T${sim.targetTime}`,
          targetTimestamp: `${sim.targetDate}T${sim.targetTime}:00`,
          isEncrypted:     false,
          selfDestructs:   false,
        }),
      });

      clearInterval(sendId);
      const body = await res.json() as {
        data?: { dmail: { id: string }; newDivergence: number };
        error?: string;
      };

      if (res.ok && body.data) {
        playDing();
        setSim((s) => ({ ...s, status: "SUCCESS", progress: 100 }));
        addLog(`✓ Transmission successful`);
        addLog(`∿ ${body.data.newDivergence.toFixed(6)}%`);
        addLog("El Psy Kongroo.");
        onSuccess?.(body.data.newDivergence, body.data.dmail.id);
      } else {
        throw new Error(body.error ?? "API error");
      }
    } catch (err) {
      clearInterval(sendId);
      playAlert();
      const msg = err instanceof Error ? err.message : "Unknown error";
      setSim((s) => ({ ...s, status: "FAILED", progress: 0 }));
      addLog(`✕ FAILED: ${msg.slice(0, 40)}`);
      onError?.(msg);
    }

    // Cooldown
    transmittingRef.current = false;
    setCooldown(true);
    setCooldownSecs(MICROWAVE.COOLDOWN / 1_000);

    const cd = setInterval(() => {
      setCooldownSecs((v) => {
        if (v <= 1) {
          clearInterval(cd);
          setCooldown(false);
          setSim(makeIdleState(defaultTargetDate, defaultTargetTime));
          addLog("— System ready");
          return 0;
        }
        return v - 1;
      });
    }, 1_000);
    cooldownRef.current = cd;
  }, [
    sim, cooldown, playHum, playSend, playDing, playAlert,
    onSuccess, onError, defaultTargetDate, defaultTargetTime,
  ]);

  // -----------------------------------------------------------------------
  // Imperative handle
  // -----------------------------------------------------------------------

  useImperativeHandle(ref, () => ({
    async transmit() { await transmit(); },
    reset() {
      if (intervalRef.current)  clearInterval(intervalRef.current);
      if (cooldownRef.current)  clearInterval(cooldownRef.current);
      transmittingRef.current = false;
      setCooldown(false);
      setSim(makeIdleState(defaultTargetDate, defaultTargetTime));
      setLog([]);
    },
    getState() { return sim; },
  }), [transmit, sim, defaultTargetDate, defaultTargetTime]);

  // -----------------------------------------------------------------------
  // Cleanup
  // -----------------------------------------------------------------------

  useEffect(() => () => {
    if (intervalRef.current)  clearInterval(intervalRef.current);
    if (cooldownRef.current)  clearInterval(cooldownRef.current);
  }, []);

  // -----------------------------------------------------------------------
  // Derived
  // -----------------------------------------------------------------------

  const divColor      = getDivergenceColor(currentDivergence);
  const futureDiv     = currentDivergence + DIVERGENCE.DEFAULT_SHIFT;
  const futureColor   = getDivergenceColor(futureDiv);
  const displayColor  =
    sim.status === "SENDING"  ? "#3b82f6" :
    sim.status === "SUCCESS"  ? "#ffcc00" :
    sim.status === "FAILED"   ? "#c8102e" :
    "#00ff00";
  const canTransmit   = sim.status === "IDLE" && !cooldown && sim.gelBanana;

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  return (
    <div className={`space-y-3 ${className}`}>

      {/* LCD Display */}
      <motion.div
        className="relative border-2 p-4 overflow-hidden"
        style={{
          borderColor: `${displayColor}66`,
          background:  "#010101",
          boxShadow:   `inset 0 0 20px ${displayColor}08, 0 0 12px ${displayColor}22`,
        }}
        animate={
          sim.status === "HEATING"
            ? { boxShadow: [`0 0 8px ${displayColor}22`, `0 0 24px ${displayColor}55`, `0 0 8px ${displayColor}22`] }
            : {}
        }
        transition={{ duration: 0.8, repeat: Infinity }}
      >
        {/* Scanlines */}
        <div className="absolute inset-0 bg-scanlines opacity-25 pointer-events-none" />

        <div className="flex flex-col items-center gap-2 relative z-10">
          {/* Progress arc */}
          {(sim.status === "HEATING" || sim.status === "SENDING") && (
            <div className="relative" style={{ width: compact ? 60 : 80, height: compact ? 60 : 80 }}>
              <ProgressArc
                progress={sim.progress}
                color={displayColor}
                size={compact ? 60 : 80}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span
                  className={`font-pixel ${compact ? "text-[9px]" : "text-[10px]"}`}
                  style={{ color: displayColor }}
                >
                  {Math.round(sim.progress)}%
                </span>
              </div>
            </div>
          )}

          {/* Time digits */}
          {sim.status === "IDLE" || sim.status === "SUCCESS" || sim.status === "FAILED" ? (
            <div className="flex items-center gap-0.5">
              {sim.targetTime.split("").map((char, i) => (
                <LCDChar
                  key={i}
                  char={char}
                  color={displayColor}
                  size={compact ? "sm" : "md"}
                />
              ))}
            </div>
          ) : null}

          {/* Status badge */}
          <StatusBadge status={sim.status} compact={compact} />
        </div>
      </motion.div>

      {/* Time controls */}
      {sim.status === "IDLE" && !cooldown && (
        <div className="flex items-center justify-center gap-3">
          {[
            { label: "+1m",  delta: 60   },
            { label: "+10s", delta: 10   },
            { label: "-10s", delta: -10  },
            { label: "-1m",  delta: -60  },
          ].map(({ label, delta }) => (
            <div key={label} className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => adjustTime(delta)}
                className={`
                  ${compact ? "px-2 py-1 text-[9px]" : "px-2.5 py-1.5 text-[10px]"}
                  border border-crt-800 hover:border-neon-800 text-crt-600
                  hover:text-neon-500 font-mono transition-all
                `}
              >
                {label}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Target date */}
      {!compact && sim.status === "IDLE" && (
        <div className="space-y-1">
          <label className="block font-pixel text-[9px] text-neon-700 tracking-widest">
            TARGET DATE
          </label>
          <input
            type="date"
            value={sim.targetDate}
            onChange={(e) => setSim((s) => ({ ...s, targetDate: e.target.value }))}
            className="input-lab w-full text-sm"
          />
        </div>
      )}

      {/* Gel banana */}
      <GelBananaSlot
        inserted={sim.gelBanana}
        onToggle={() => {
          setSim((s) => {
            const next = !s.gelBanana;
            addLog(next ? "🍌 Gel-banana inserted" : "🍌 Gel-banana removed");
            return { ...s, gelBanana: next };
          });
        }}
        disabled={sim.status !== "IDLE"}
        compact={compact}
      />

      {/* Divergence preview */}
      {!compact && (
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2 border text-center" style={{ borderColor: `${divColor}33` }}>
            <p className="font-mono text-[9px] text-crt-600">NOW</p>
            <p className="font-diverge text-base" style={{ color: divColor }}>
              {currentDivergence.toFixed(4)}%
            </p>
          </div>
          <div className="p-2 border text-center" style={{ borderColor: `${futureColor}33` }}>
            <p className="font-mono text-[9px] text-crt-600">AFTER</p>
            <p className="font-diverge text-base" style={{ color: futureColor }}>
              {futureDiv.toFixed(4)}%
            </p>
          </div>
        </div>
      )}

      {/* Transmit button */}
      <motion.button
        type="button"
        onClick={() => void transmit()}
        disabled={!canTransmit && !cooldown}
        className={`
          w-full border font-pixel tracking-widest transition-all duration-200
          ${compact ? "py-2 text-[9px]" : "py-3 text-[10px]"}
          flex items-center justify-center gap-2
          ${canTransmit
            ? "border-neon-500 text-neon-500 hover:bg-neon-500 hover:text-lab-900"
            : "border-crt-800 text-crt-700 cursor-not-allowed"}
          disabled:opacity-40
        `}
        style={{ boxShadow: canTransmit ? "0 0 12px rgba(0,255,0,0.2)" : "none" }}
        whileTap={canTransmit ? { scale: 0.98 } : {}}
      >
        {sim.status === "HEATING"  && <><Zap   className="w-3.5 h-3.5 animate-pulse" /> HEATING...</>}
        {sim.status === "SENDING"  && <><Phone  className="w-3.5 h-3.5 animate-bounce" /> TRANSMITTING...</>}
        {sim.status === "SUCCESS"  && <><CheckCircle  className="w-3.5 h-3.5" /> COMPLETE</>}
        {sim.status === "FAILED"   && <><AlertTriangle className="w-3.5 h-3.5" /> FAILED</>}
        {sim.status === "IDLE" && cooldown  && <><Clock className="w-3.5 h-3.5" /> COOLDOWN {cooldownSecs}s</>}
        {sim.status === "IDLE" && !cooldown && !sim.gelBanana && <>INSERT GEL-BANANA</>}
        {sim.status === "IDLE" && !cooldown && sim.gelBanana  && <><Zap className="w-3.5 h-3.5" /> SEND D-MAIL</>}
      </motion.button>

      {/* Operation log */}
      {log.length > 0 && (
        <div className="space-y-0.5 px-1">
          {log.map((line, i) => (
            <motion.p
              key={i}
              className="font-mono text-[10px] leading-relaxed"
              style={{
                color: line.startsWith("✕") ? "#c8102e"
                  : line.startsWith("✓") || line.startsWith("El") ? "#ffcc00"
                  : "#444",
              }}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.1 }}
            >
              {line}
            </motion.p>
          ))}
        </div>
      )}
    </div>
  );
});

MicrowaveInterface.displayName = "MicrowaveInterface";
export default MicrowaveInterface;
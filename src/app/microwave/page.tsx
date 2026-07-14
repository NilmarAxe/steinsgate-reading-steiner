"use client";

// =============================================================================
// src/app/microwave/page.tsx
// Phone Microwave Simulator — Future Gadget #8
// The legendary device that started it all.
// Insert phone + gel banana → send D-Mail to the past → shift world lines.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { useRouter }                   from "next/navigation";
import { useSession }                  from "next-auth/react";
import { motion, AnimatePresence }     from "framer-motion";
import { useSound }                    from "use-sound";
import {
  Zap,
  Phone,
  Clock,
  AlertTriangle,
  CheckCircle,
  ChevronUp,
  ChevronDown,
  RotateCcw,
}                                      from "lucide-react";

import { MICROWAVE, DIVERGENCE, ROUTES, SOUNDS } from "@/constants";
import { getDivergenceColor }                    from "@/constants";
import type { MicrowaveSimulation }              from "@/types";

// ---------------------------------------------------------------------------
// Simulation states
// ---------------------------------------------------------------------------

const IDLE_STATE: MicrowaveSimulation = {
  targetTime:      "00:00:30",
  targetDate:      new Date().toISOString().split("T")[0]!,
  gelBanana:       false,
  divergenceShift: DIVERGENCE.DEFAULT_SHIFT,
  status:          "IDLE",
  progress:        0,
};

// ---------------------------------------------------------------------------
// Display segments — 7-segment style digits
// ---------------------------------------------------------------------------

function SevenSegDigit({ char }: { char: string }) {
  return (
    <span
      className="font-diverge text-5xl tabular-nums leading-none"
      style={{
        color:      "#00ff00",
        textShadow: "0 0 10px #00ff00, 0 0 20px #00ff0066",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {char}
    </span>
  );
}

function MicrowaveDisplay({ time, status }: { time: string; status: MicrowaveSimulation["status"] }) {
  const color =
    status === "FAILED"  ? "#c8102e" :
    status === "SUCCESS" ? "#ffcc00" :
    status === "SENDING" ? "#3b82f6" :
    "#00ff00";

  const [blink, setBlink] = useState(true);

  useEffect(() => {
    if (status === "IDLE") {
      const id = setInterval(() => setBlink((v) => !v), 600);
      return () => clearInterval(id);
    }
    setBlink(true);
    return undefined;
  }, [status]);

  return (
    <div
      className="relative flex items-center justify-center gap-1 px-6 py-4 border-2"
      style={{
        borderColor: `${color}66`,
        background:  "rgba(0,0,0,0.8)",
        boxShadow:   `inset 0 0 20px ${color}11, 0 0 10px ${color}33`,
      }}
    >
      {/* Scanlines inside display */}
      <div className="absolute inset-0 bg-scanlines opacity-30 pointer-events-none" />

      {/* Time digits */}
      <div
        className="flex items-center gap-0.5 relative z-10"
        style={{ opacity: status === "IDLE" && !blink ? 0.3 : 1, transition: "opacity 0.1s" }}
      >
        {time.split("").map((char, i) => (
          <SevenSegDigit key={i} char={char} />
        ))}
      </div>

      {/* Status text */}
      {status !== "IDLE" && status !== "HEATING" && (
        <motion.div
          className="absolute bottom-1 left-0 right-0 text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <span
            className="font-pixel text-[8px] tracking-widest"
            style={{ color }}
          >
            {status}
          </span>
        </motion.div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function MicrowavePage() {
  const { data: session }           = useSession();
  const router                      = useRouter();
  const [sim, setSim]               = useState<MicrowaveSimulation>(IDLE_STATE);
  const [cooldown, setCooldown]     = useState(false);
  const [cooldownSecs, setCooldownSecs] = useState(0);
  const [displayTime, setDisplayTime]  = useState("00:00:30");
  const [currentDiv, setCurrentDiv]    = useState(DIVERGENCE.INITIAL);
  const [showInfo, setShowInfo]        = useState(false);
  const [log, setLog]                  = useState<string[]>([]);
  const intervalRef                    = useRef<NodeJS.Timeout | null>(null);
  const cooldownRef                    = useRef<NodeJS.Timeout | null>(null);

  // Sounds
  const [playHum]    = useSound(SOUNDS.MICROWAVE_HUM,  { volume: 0.4, loop: true });
  const [stopHum,]   = useSound(SOUNDS.MICROWAVE_HUM,  { volume: 0 });
  const [playDing]   = useSound(SOUNDS.MICROWAVE_DING, { volume: 0.7 });
  const [playSend]   = useSound(SOUNDS.DMAIL_SEND,     { volume: 0.6 });
  const [playAlert]  = useSound(SOUNDS.SERN_ALERT,     { volume: 0.5 });

  // -------------------------------------------------------------------------
  // Fetch current divergence
  // -------------------------------------------------------------------------

  useEffect(() => {
    const fetch_ = async () => {
      try {
        const res  = await fetch("/api/divergence");
        const data = await res.json() as { data: { value: number } };
        setCurrentDiv(data.data.value);
      } catch { /* silent */ }
    };
    void fetch_();
  }, []);

  // -------------------------------------------------------------------------
  // Parse seconds from HH:MM:SS
  // -------------------------------------------------------------------------

  function timeToSeconds(t: string): number {
    const parts = t.split(":").map(Number);
    return (parts[0]! * 3600) + (parts[1]! * 60) + (parts[2]! ?? 0);
  }

  function secondsToTime(s: number): string {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return [h, m, sec].map((v) => String(v).padStart(2, "0")).join(":");
  }

  // -------------------------------------------------------------------------
  // Time adjust buttons
  // -------------------------------------------------------------------------

  const adjustTime = (deltaSeconds: number) => {
    if (sim.status !== "IDLE") return;
    const current = timeToSeconds(displayTime);
    const next    = Math.max(1, Math.min(3599, current + deltaSeconds));
    setDisplayTime(secondsToTime(next));
    setSim((s) => ({ ...s, targetTime: secondsToTime(next) }));
  };

  // -------------------------------------------------------------------------
  // Gel banana toggle
  // -------------------------------------------------------------------------

  const toggleGelBanana = () => {
    if (sim.status !== "IDLE") return;
    setSim((s) => {
      const next = !s.gelBanana;
      addLog(next ? "> Gel-banana inserted. Temporal catalyst ready." : "> Gel-banana removed.");
      return { ...s, gelBanana: next };
    });
  };

  // -------------------------------------------------------------------------
  // Log helper
  // -------------------------------------------------------------------------

  const addLog = (line: string) => {
    setLog((prev) => [...prev.slice(-19), line]);
  };

  // -------------------------------------------------------------------------
  // Main sequence — HEAT → SEND → SUCCESS/FAIL
  // -------------------------------------------------------------------------

  const startSequence = async () => {
    if (cooldown || sim.status !== "IDLE") return;

    // Validate gel banana
    if (!sim.gelBanana) {
      addLog("> ERROR: Gel-banana not detected. Temporal catalyst required.");
      setSim((s) => ({ ...s, status: "FAILED" }));
      playAlert();
      setTimeout(() => setSim((s) => ({ ...s, status: "IDLE" })), 2000);
      return;
    }

    addLog("> Initiating temporal transmission sequence...");
    addLog(`> Target: ${sim.targetDate} ${sim.targetTime}`);
    addLog(`> Estimated divergence shift: +${DIVERGENCE.DEFAULT_SHIFT.toFixed(6)}%`);

    // Phase 1 — HEATING
    setSim((s) => ({ ...s, status: "HEATING", progress: 0 }));
    playHum();

    let progress = 0;
    const heatInterval = setInterval(() => {
      progress += (100 / (MICROWAVE.HEAT_DURATION / 100));
      setSim((s) => ({ ...s, progress: Math.min(progress, 50) }));
      if (progress >= 50) {
        clearInterval(heatInterval);
        addLog("> Heating complete. Engaging D-Mail protocol...");
        void runSendPhase();
      }
    }, 100);

    intervalRef.current = heatInterval;
  };

  const runSendPhase = async () => {
    setSim((s) => ({ ...s, status: "SENDING", progress: 50 }));
    stopHum();
    playSend();

    addLog("> Compressing message to 36 bytes...");
    addLog("> Attaching to IBN 5100 signal...");

    let progress = 50;
    const sendInterval = setInterval(() => {
      progress += (50 / (MICROWAVE.SEND_DURATION / 100));
      setSim((s) => ({ ...s, progress: Math.min(progress, 100) }));
      if (progress >= 100) clearInterval(sendInterval);
    }, 100);

    // Call the API
    try {
      const res = await fetch("/api/dmail", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          subject:         `[PHONE MICROWAVE] ${sim.targetDate} ${sim.targetTime}`,
          content:         `D-Mail transmitted via Future Gadget #8 (Phone Microwave) at ${new Date().toISOString()}. Target timestamp: ${sim.targetDate}T${sim.targetTime}`,
          targetTimestamp: `${sim.targetDate}T${sim.targetTime}:00`,
          isEncrypted:     false,
          selfDestructs:   false,
        }),
      });

      clearInterval(sendInterval);

      if (res.ok) {
        const data = await res.json() as { data: { newDivergence: number } };
        playDing();
        setCurrentDiv(data.data.newDivergence);
        setSim((s) => ({ ...s, status: "SUCCESS", progress: 100 }));
        addLog(`> Transmission successful.`);
        addLog(`> New divergence: ${data.data.newDivergence.toFixed(6)}%`);
        addLog(`> El Psy Kongroo.`);
      } else {
        throw new Error("API error");
      }
    } catch {
      clearInterval(sendInterval);
      playAlert();
      setSim((s) => ({ ...s, status: "FAILED", progress: 0 }));
      addLog("> TRANSMISSION FAILED — SERN interference detected.");
      addLog("> Timeline unchanged.");
    }

    // Cooldown
    startCooldown();
  };

  // -------------------------------------------------------------------------
  // Cooldown timer
  // -------------------------------------------------------------------------

  const startCooldown = () => {
    setCooldown(true);
    setCooldownSecs(MICROWAVE.COOLDOWN / 1000);

    const id = setInterval(() => {
      setCooldownSecs((v) => {
        if (v <= 1) {
          clearInterval(id);
          setCooldown(false);
          setSim(IDLE_STATE);
          setDisplayTime("00:00:30");
          addLog("> System ready. Temporal cooldown complete.");
          return 0;
        }
        return v - 1;
      });
    }, 1000);

    cooldownRef.current = id;
  };

  // -------------------------------------------------------------------------
  // Cleanup
  // -------------------------------------------------------------------------

  useEffect(() => {
    return () => {
      if (intervalRef.current)  clearInterval(intervalRef.current);
      if (cooldownRef.current)  clearInterval(cooldownRef.current);
    };
  }, []);

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const divColor    = getDivergenceColor(currentDiv);
  const futureDiv   = currentDiv + DIVERGENCE.DEFAULT_SHIFT;
  const futureColor = getDivergenceColor(futureDiv);

  const canSend = sim.status === "IDLE" && !cooldown;

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="max-w-4xl mx-auto space-y-6">

      {/* Header */}
      <div>
        <p className="font-mono text-xs text-crt-600 tracking-widest mb-1">
          FUTURE GADGET #8
        </p>
        <h1 className="font-pixel text-lg text-neon-500 text-glow-green">
          PHONE MICROWAVE
        </h1>
        <p className="font-mono text-sm text-crt-500 mt-1">
          (Name subject to change)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ---------------------------------------------------------------- */}
        {/* Microwave unit                                                    */}
        {/* ---------------------------------------------------------------- */}
        <div className="space-y-4">

          {/* Housing */}
          <motion.div
            className="border-2 border-crt-700 bg-lab-900 p-5 space-y-4 relative overflow-hidden"
            animate={sim.status === "HEATING"
              ? { boxShadow: ["0 0 10px #00ff0033", "0 0 30px #00ff0066", "0 0 10px #00ff0033"] }
              : sim.status === "SENDING"
                ? { boxShadow: ["0 0 10px #3b82f633", "0 0 30px #3b82f666", "0 0 10px #3b82f633"] }
                : { boxShadow: "0 0 5px #0a0a0a" }
            }
            transition={{ duration: 0.8, repeat: Infinity }}
          >

            {/* Brand */}
            <div className="flex items-center justify-between">
              <p className="font-pixel text-[10px] text-crt-600 tracking-widest">
                FUTURE GADGET LAB
              </p>
              <p className="font-mono text-[10px] text-crt-700">
                MODEL FG-204
              </p>
            </div>

            {/* Display */}
            <MicrowaveDisplay time={displayTime} status={sim.status} />

            {/* Progress bar */}
            <div className="h-2 border border-neon-900/50 bg-lab-800 overflow-hidden">
              <motion.div
                className="h-full"
                style={{
                  background: sim.status === "SENDING"
                    ? "linear-gradient(90deg, #3b82f6, #00ff00)"
                    : sim.status === "SUCCESS"
                      ? "#ffcc00"
                      : sim.status === "FAILED"
                        ? "#c8102e"
                        : "#00ff00",
                }}
                animate={{ width: `${sim.progress}%` }}
                transition={{ duration: 0.1 }}
              />
            </div>

            {/* Time controls */}
            <div className="flex items-center justify-center gap-4">
              {[
                { label: "+1h",  delta: 3600  },
                { label: "+10m", delta: 600   },
                { label: "+1m",  delta: 60    },
                { label: "+10s", delta: 10    },
              ].map(({ label, delta }) => (
                <div key={label} className="flex flex-col items-center gap-1">
                  <button
                    onClick={() => adjustTime(delta)}
                    disabled={sim.status !== "IDLE"}
                    className="w-8 h-8 border border-crt-700 hover:border-neon-700 text-crt-500
                      hover:text-neon-500 flex items-center justify-center transition-all
                      disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[9px] text-crt-600">{label}</span>
                  <button
                    onClick={() => adjustTime(-delta)}
                    disabled={sim.status !== "IDLE"}
                    className="w-8 h-8 border border-crt-700 hover:border-neon-700 text-crt-500
                      hover:text-neon-500 flex items-center justify-center transition-all
                      disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Target date */}
            <div>
              <label className="block font-pixel text-[9px] text-neon-700 tracking-widest mb-1.5">
                TARGET DATE
              </label>
              <input
                type="date"
                value={sim.targetDate}
                onChange={(e) => setSim((s) => ({ ...s, targetDate: e.target.value }))}
                disabled={sim.status !== "IDLE"}
                className="input-lab w-full disabled:opacity-40"
              />
            </div>

            {/* Gel banana toggle */}
            <button
              onClick={toggleGelBanana}
              disabled={sim.status !== "IDLE"}
              className={`
                w-full flex items-center gap-3 px-4 py-3 border transition-all duration-200
                disabled:opacity-40 disabled:cursor-not-allowed
                ${sim.gelBanana
                  ? "border-neon-600/50 bg-neon-950/20 text-neon-400"
                  : "border-crt-800 text-crt-600 hover:border-crt-600 hover:text-crt-400"}
              `}
            >
              <span className="text-lg">🍌</span>
              <div className="text-left">
                <p className="font-pixel text-[9px] tracking-widest">
                  {sim.gelBanana ? "GEL-BANANA: INSERTED" : "GEL-BANANA: EMPTY"}
                </p>
                <p className="font-mono text-[10px] text-crt-600 mt-0.5">
                  Temporal catalyst — required for transmission
                </p>
              </div>
              <div
                className="ml-auto w-2 h-2 rounded-full transition-all"
                style={{
                  background: sim.gelBanana ? "#00ff00" : "#333",
                  boxShadow:  sim.gelBanana ? "0 0 6px #00ff00" : "none",
                }}
              />
            </button>

            {/* START button */}
            <motion.button
              onClick={() => void startSequence()}
              disabled={!canSend}
              className={`
                w-full py-4 font-pixel text-[10px] tracking-widest
                border transition-all duration-200
                flex items-center justify-center gap-3
                disabled:opacity-30 disabled:cursor-not-allowed
                ${canSend
                  ? "border-neon-500 text-neon-500 hover:bg-neon-500 hover:text-lab-900"
                  : "border-crt-800 text-crt-700"}
              `}
              style={{ boxShadow: canSend ? "0 0 16px rgba(0,255,0,0.2)" : "none" }}
              whileTap={canSend ? { scale: 0.98 } : {}}
            >
              {sim.status === "HEATING" && (
                <><Zap className="w-4 h-4 animate-pulse" /> HEATING...</>
              )}
              {sim.status === "SENDING" && (
                <><Phone className="w-4 h-4 animate-bounce" /> TRANSMITTING...</>
              )}
              {sim.status === "SUCCESS" && (
                <><CheckCircle className="w-4 h-4" /> TRANSMISSION COMPLETE</>
              )}
              {sim.status === "FAILED" && (
                <><AlertTriangle className="w-4 h-4" /> TRANSMISSION FAILED</>
              )}
              {sim.status === "IDLE" && !cooldown && (
                <><Zap className="w-4 h-4" /> SEND D-MAIL</>
              )}
              {cooldown && (
                <><Clock className="w-4 h-4" /> COOLDOWN: {cooldownSecs}s</>
              )}
            </motion.button>
          </motion.div>

          {/* Divergence impact */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className="p-3 border"
              style={{ borderColor: `${divColor}33` }}
            >
              <p className="font-mono text-[10px] text-crt-600 tracking-widest">CURRENT</p>
              <p className="font-diverge text-lg" style={{ color: divColor }}>
                {currentDiv.toFixed(6)}%
              </p>
            </div>
            <div
              className="p-3 border"
              style={{ borderColor: `${futureColor}33` }}
            >
              <p className="font-mono text-[10px] text-crt-600 tracking-widest">AFTER SEND</p>
              <p className="font-diverge text-lg" style={{ color: futureColor }}>
                {futureDiv.toFixed(6)}%
              </p>
            </div>
          </div>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Terminal log + info                                               */}
        {/* ---------------------------------------------------------------- */}
        <div className="space-y-4">

          {/* Operation log */}
          <div className="border border-neon-900/30 bg-lab-900/50">
            <div className="flex items-center justify-between px-4 py-2 border-b border-neon-900/30">
              <p className="font-pixel text-[9px] text-neon-700 tracking-widest">
                OPERATION LOG
              </p>
              <button
                onClick={() => setLog([])}
                className="text-crt-700 hover:text-crt-500 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
            <div
              className="p-4 font-mono text-xs space-y-1 overflow-y-auto terminal-scroll"
              style={{ minHeight: "200px", maxHeight: "300px" }}
            >
              {log.length === 0 ? (
                <p className="text-crt-700">
                  Awaiting operation...<span className="cursor-blink" />
                </p>
              ) : (
                log.map((line, i) => (
                  <motion.p
                    key={i}
                    className={`
                      leading-relaxed
                      ${line.includes("ERROR") || line.includes("FAILED")
                        ? "text-sern-400"
                        : line.includes("successful") || line.includes("Kongroo")
                          ? "text-amber-400"
                          : "text-neon-600"}
                    `}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.1 }}
                  >
                    {line}
                  </motion.p>
                ))
              )}
            </div>
          </div>

          {/* How it works */}
          <div className="border border-neon-900/20 bg-lab-900/30">
            <button
              onClick={() => setShowInfo((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-left"
            >
              <p className="font-pixel text-[9px] text-crt-600 tracking-widest">
                HOW IT WORKS
              </p>
              <span className="text-crt-600">
                {showInfo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </span>
            </button>
            <AnimatePresence>
              {showInfo && (
                <motion.div
                  className="px-4 pb-4 space-y-2 border-t border-neon-900/20"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{    height: 0, opacity: 0 }}
                >
                  {[
                    "1. Insert the gel-banana as a temporal catalyst.",
                    "2. Set the target timestamp (date + time offset).",
                    "3. Connect your phone to the microwave.",
                    "4. Press SEND D-MAIL to initiate transmission.",
                    "5. The IBN 5100 signal compresses and sends your message to the past.",
                    "6. World line divergence shifts by approximately 0.000337%.",
                    "7. Reading Steiner activates in those with the ability.",
                  ].map((step, i) => (
                    <p key={i} className="font-mono text-xs text-crt-600 leading-relaxed">
                      {step}
                    </p>
                  ))}
                  <p className="font-mono text-xs text-sern-600 mt-3">
                    ⚠ SERN monitors all D-Mail transmissions via their LHC network.
                    Use encrypted D-Mails when possible.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Navigation */}
          <div className="flex gap-3">
            <button
              onClick={() => router.push(ROUTES.DMAIL)}
              className="flex-1 py-2 font-mono text-xs text-crt-600 border border-crt-800
                hover:border-neon-900 hover:text-neon-600 transition-all"
            >
              VIEW D-MAILS →
            </button>
            <button
              onClick={() => router.push(ROUTES.WORLDLINES)}
              className="flex-1 py-2 font-mono text-xs text-crt-600 border border-crt-800
                hover:border-neon-900 hover:text-neon-600 transition-all"
            >
              WORLD LINES →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
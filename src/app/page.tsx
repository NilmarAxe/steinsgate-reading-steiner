"use client";

// =============================================================================
// src/app/page.tsx
// Landing Page — El Psy Kongroo
// Immersive entry point to the Future Gadget Lab.
// Divergence meter, typewriter intro, CRT boot sequence and Lab access gate.
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";

import { DIVERGENCE, APP, ROUTES } from "@/constants";
import { getDivergenceColor, getDivergenceLabel } from "@/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type BootPhase =
  | "off"         // Screen is black
  | "crt-on"      // CRT power-on animation
  | "bios"        // BIOS-style boot text
  | "title"       // Title card + divergence meter
  | "ready";      // CTA visible

// ---------------------------------------------------------------------------
// Boot messages — BIOS sequence
// ---------------------------------------------------------------------------

const BOOT_MESSAGES = [
  "> FUTURE GADGET LAB OS v2.0.11",
  "> Initializing temporal core...",
  "> Loading Reading Steiner module... [OK]",
  "> Connecting to IBN 5100...",
  "> D-Mail transmission channel: OPEN",
  "> Divergence Meter calibrating...",
  `> Current divergence: ${DIVERGENCE.INITIAL.toFixed(6)}%`,
  "> SERN surveillance: DETECTED",
  "> Encryption layer: ACTIVE",
  "> Welcome to the Future Gadget Lab.",
  "> El Psy Kongroo.",
] as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LandingPage() {
  const router                        = useRouter();
  const { data: session, status }     = useSession();
  const [phase, setPhase]             = useState<BootPhase>("off");
  const [bootLines, setBootLines]     = useState<string[]>([]);
  const [divergence, setDivergence]   = useState(DIVERGENCE.INITIAL);
  const [isShifting, setIsShifting]   = useState(false);
  const [showCursor, setShowCursor]   = useState(true);
  const bootRef                       = useRef<NodeJS.Timeout | null>(null);
  const scrollRef                     = useRef<HTMLDivElement>(null);

  // -------------------------------------------------------------------------
  // Redirect if already authenticated
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (status === "authenticated") {
      router.replace(ROUTES.LAB);
    }
  }, [status, router]);

  // -------------------------------------------------------------------------
  // Boot sequence
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (status === "loading") return;

    const sequence = async () => {
      // 1. Brief black screen
      await delay(300);
      setPhase("crt-on");

      // 2. CRT power-on animation completes
      await delay(700);
      setPhase("bios");

      // 3. Type out BIOS lines
      for (let i = 0; i < BOOT_MESSAGES.length; i++) {
        await delay(i === 0 ? 200 : 160);
        setBootLines((prev) => [...prev, BOOT_MESSAGES[i] as string]);

        // Auto-scroll terminal
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      }

      // 4. Divergence shift animation
      await delay(600);
      setIsShifting(true);
      await animateDivergence(DIVERGENCE.INITIAL, DIVERGENCE.STEINS_GATE, 1200);
      await delay(400);
      await animateDivergence(DIVERGENCE.STEINS_GATE, DIVERGENCE.INITIAL, 800);
      setIsShifting(false);

      // 5. Show title
      await delay(500);
      setPhase("title");

      // 6. Show CTA
      await delay(1200);
      setPhase("ready");
    };

    void sequence();

    return () => {
      if (bootRef.current) clearTimeout(bootRef.current);
    };
  }, [status]);

  // -------------------------------------------------------------------------
  // Cursor blink
  // -------------------------------------------------------------------------
  useEffect(() => {
    const id = setInterval(() => setShowCursor((v) => !v), 530);
    return () => clearInterval(id);
  }, []);

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  function delay(ms: number): Promise<void> {
    return new Promise((res) => {
      bootRef.current = setTimeout(res, ms);
    });
  }

  async function animateDivergence(
    from: number,
    to: number,
    durationMs: number
  ): Promise<void> {
    const steps    = 60;
    const stepTime = durationMs / steps;
    const delta    = (to - from) / steps;
    for (let i = 0; i < steps; i++) {
      await delay(stepTime);
      setDivergence((v) => parseFloat((v + delta).toFixed(6)));
    }
  }

  const divergenceLabel = getDivergenceLabel(divergence);
  const divergenceColor = getDivergenceColor(divergence);

  // -------------------------------------------------------------------------
  // Loading guard
  // -------------------------------------------------------------------------
  if (status === "loading" || status === "authenticated") {
    return (
      <div className="min-h-screen bg-lab-800 flex items-center justify-center">
        <p className="font-mono text-neon-500 text-lg animate-pulse">
          Reading Steiner...
        </p>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <main className="relative min-h-screen bg-lab-800 overflow-hidden flex flex-col items-center justify-center">

      {/* Neon grid background */}
      <div className="absolute inset-0 bg-neon-grid opacity-60 pointer-events-none" />

      {/* ------------------------------------------------------------------ */}
      {/* CRT Power-on flash                                                  */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {phase === "off" && (
          <motion.div
            key="black"
            className="absolute inset-0 bg-black z-50"
            exit={{ opacity: 0, scaleY: 0 }}
            transition={{ duration: 0.4, ease: "easeIn" }}
          />
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* BIOS Boot sequence                                                  */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {(phase === "bios" || phase === "crt-on") && (
          <motion.div
            key="bios"
            className="absolute inset-0 z-40 flex flex-col justify-start px-8 pt-16 pb-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            {/* Terminal window */}
            <div
              ref={scrollRef}
              className="w-full max-w-3xl mx-auto font-mono text-sm text-neon-500 space-y-1 overflow-hidden"
              style={{ maxHeight: "70vh" }}
            >
              {bootLines.map((line, i) => (
                <motion.p
                  key={i}
                  className={`
                    leading-relaxed
                    ${line.includes("SERN")    ? "text-sern-500 text-glow-red"   : ""}
                    ${line.includes("OK")      ? "text-neon-400 text-glow-green" : ""}
                    ${line.includes("Kongroo") ? "text-amber text-glow-amber"    : ""}
                    ${!line.includes("SERN") && !line.includes("OK") && !line.includes("Kongroo")
                      ? "text-neon-500 text-phosphor"
                      : ""}
                  `}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.1 }}
                >
                  {line}
                  {i === bootLines.length - 1 && (
                    <span
                      className="inline-block ml-1"
                      style={{ opacity: showCursor ? 1 : 0 }}
                    >
                      █
                    </span>
                  )}
                </motion.p>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* Title Card + Divergence Meter                                       */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {(phase === "title" || phase === "ready") && (
          <motion.div
            key="title"
            className="relative z-30 flex flex-col items-center gap-10 px-6 text-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          >
            {/* Lab number */}
            <motion.p
              className="font-pixel text-xs text-neon-600 tracking-[0.3em] uppercase"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
            >
              {APP.CODENAME}
            </motion.p>

            {/* Main title */}
            <motion.div
              className="space-y-2"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              <h1
                className="font-pixel text-2xl md:text-4xl text-neon-500 text-glow-green leading-tight"
                data-text="STEINS;GATE"
              >
                STEINS;GATE
              </h1>
              <h2 className="font-mono text-xl md:text-3xl text-neon-400 tracking-widest">
                : Reading Steiner
              </h2>
            </motion.div>

            {/* Divergence Meter */}
            <motion.div
              className="flex flex-col items-center gap-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              <p className="font-mono text-xs text-crt-600 tracking-[0.2em] uppercase">
                World Line Divergence
              </p>

              {/* Meter display */}
              <div
                className="relative px-8 py-4 border font-diverge"
                style={{
                  borderColor: divergenceColor,
                  boxShadow: `0 0 20px ${divergenceColor}66, inset 0 0 10px ${divergenceColor}11`,
                  transition: "border-color 0.3s, box-shadow 0.3s",
                }}
              >
                {/* Scanline inside meter */}
                <div className="absolute inset-0 bg-scanlines opacity-20 pointer-events-none" />

                <span
                  className="text-diverge-lg tabular-nums tracking-[0.4em]"
                  style={{
                    color: divergenceColor,
                    textShadow: `0 0 20px ${divergenceColor}, 0 0 40px ${divergenceColor}88`,
                    transition: "color 0.3s, text-shadow 0.3s",
                  }}
                >
                  {divergence.toFixed(DIVERGENCE.PRECISION)}
                  <span className="text-2xl ml-1">%</span>
                </span>

                {/* Shifting indicator */}
                <AnimatePresence>
                  {isShifting && (
                    <motion.div
                      className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 text-xs font-mono"
                      style={{
                        color:       divergenceColor,
                        borderColor: divergenceColor,
                        border:      `1px solid`,
                        background:  "#0a0a0a",
                      }}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                    >
                      SHIFTING
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Label */}
              <p
                className="font-mono text-xs tracking-widest"
                style={{ color: divergenceColor }}
              >
                {divergenceLabel.replace(/_/g, " ")}
              </p>
            </motion.div>

            {/* Tagline */}
            <motion.p
              className="font-mono text-base text-crt-400 max-w-md leading-relaxed"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
            >
              Send D-Mails across timelines. Shift world lines.
              <br />
              Reach the Steins;Gate.
            </motion.p>

            {/* CTA */}
            <AnimatePresence>
              {phase === "ready" && (
                <motion.div
                  key="cta"
                  className="flex flex-col sm:flex-row items-center gap-4 mt-2"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  {/* Primary — Enter the Lab */}
                  <motion.button
                    onClick={() => router.push(ROUTES.AUTH)}
                    className="
                      relative px-8 py-3 font-pixel text-xs tracking-widest
                      border border-neon-500 text-neon-500 bg-transparent
                      transition-all duration-300 cursor-pointer
                      hover:bg-neon-500 hover:text-lab-900
                    "
                    style={{
                      boxShadow: "0 0 10px rgba(0,255,0,0.3)",
                    }}
                    whileHover={{
                      boxShadow: "0 0 20px rgba(0,255,0,0.6), 0 0 40px rgba(0,255,0,0.3)",
                    }}
                    whileTap={{ scale: 0.97 }}
                  >
                    ENTER THE LAB
                  </motion.button>

                  {/* Secondary — About */}
                  <motion.button
                    onClick={() =>
                      window.open(APP.REPOSITORY, "_blank", "noopener,noreferrer")
                    }
                    className="
                      px-8 py-3 font-mono text-sm tracking-widest
                      border border-crt-700 text-crt-400 bg-transparent
                      transition-all duration-300 cursor-pointer
                      hover:border-crt-500 hover:text-crt-200
                    "
                    whileTap={{ scale: 0.97 }}
                  >
                    [ SOURCE CODE ]
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* El Psy Kongroo */}
            <AnimatePresence>
              {phase === "ready" && (
                <motion.p
                  className="font-pixel text-[10px] text-neon-800 tracking-[0.4em] mt-2"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8 }}
                >
                  EL PSY KONGROO
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* Footer — lab coordinates                                            */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {phase === "ready" && (
          <motion.footer
            className="absolute bottom-6 left-0 right-0 flex justify-between items-end px-8 pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
          >
            <p className="font-mono text-xs text-crt-700">
              AKIHABARA, TOKYO — 2010
            </p>
            <p className="font-mono text-xs text-crt-700 text-right">
              LAB MEMBER COUNT: 008
              <br />
              {APP.VERSION}
            </p>
          </motion.footer>
        )}
      </AnimatePresence>
    </main>
  );
}
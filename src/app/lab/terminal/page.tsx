"use client";

// =============================================================================
// src/app/terminal/page.tsx
// SERN Terminal — Classified Access Point
// A hidden area simulating SERN's internal system.
// Type "help" to begin. Remember: SERN is watching.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState, KeyboardEvent } from "react";
import { useSession }                                  from "next-auth/react";
import { motion, AnimatePresence }                     from "framer-motion";
import { useSound }                                    from "use-sound";
import { Terminal, Lock, Unlock, AlertTriangle }       from "lucide-react";

import { SOUNDS, TERMINAL_COMMANDS, DIVERGENCE }       from "@/constants";
import { getDivergenceColor }                          from "@/constants";
import type { TerminalCommand }                        from "@/types";

// ---------------------------------------------------------------------------
// Terminal state
// ---------------------------------------------------------------------------

type TerminalState = "locked" | "unlocked" | "sern-access";

// ---------------------------------------------------------------------------
// Command processor
// ---------------------------------------------------------------------------

const PASSPHRASE = process.env.NEXT_PUBLIC_FEATURE_TERMINAL === "false"
  ? "disabled"
  : (process.env.SERN_TERMINAL_PASSPHRASE ?? "ElPsyKongroo");

function processCommand(
  input:      string,
  state:      TerminalState,
  divergence: number,
  nickname:   string,
  memberNum:  number,
): { output: string; newState?: TerminalState; isSuccess: boolean } {
  const cmd = input.trim().toLowerCase();
  const raw = input.trim();

  // -------------------------------------------------------------------------
  // Locked state — only accepts passphrase
  // -------------------------------------------------------------------------

  if (state === "locked") {
    if (raw === PASSPHRASE || raw === "ElPsyKongroo") {
      return {
        output:    `ACCESS GRANTED.\nWelcome, Lab Member #${String(memberNum).padStart(3, "0")}.\nType "help" for available commands.`,
        newState:  "unlocked",
        isSuccess: true,
      };
    }
    if (cmd === "help") {
      return {
        output:    "TERMINAL LOCKED.\nEnter the passphrase to gain access.\nHint: El Psy ___?",
        isSuccess: false,
      };
    }
    return {
      output:    `AUTHENTICATION REQUIRED.\nPassphrase incorrect. Attempt logged.\n[${new Date().toISOString()}] FAILED ACCESS — ${nickname}`,
      isSuccess: false,
    };
  }

  // -------------------------------------------------------------------------
  // SERN access mode — special commands
  // -------------------------------------------------------------------------

  if (state === "sern-access") {
    if (cmd === "exit" || cmd === "logout") {
      return {
        output:    "Disconnecting from SERN mainframe...\nConnection terminated.\nYour access has been logged.",
        newState:  "unlocked",
        isSuccess: true,
      };
    }
    if (cmd.startsWith("cat ")) {
      const file = cmd.slice(4).trim();
      return {
        output: SERN_FILES[file] ?? `cat: ${file}: No such file or directory`,
        isSuccess: !!SERN_FILES[file],
      };
    }
    if (cmd === "ls") {
      return {
        output:    "operation_urd.txt  jellyman_report.txt  lab_member_db.txt\ntimeline_map.dat   ibm5100_access.log  reading_steiner.enc",
        isSuccess: true,
      };
    }
    return processUnlockedCommand(cmd, raw, divergence, nickname, memberNum);
  }

  // -------------------------------------------------------------------------
  // Unlocked state — full command set
  // -------------------------------------------------------------------------

  return processUnlockedCommand(cmd, raw, divergence, nickname, memberNum);
}

function processUnlockedCommand(
  cmd:       string,
  raw:       string,
  divergence:number,
  nickname:  string,
  memberNum: number,
): { output: string; newState?: TerminalState; isSuccess: boolean } {

  switch (cmd) {

    case "help":
      return {
        output: `FUTURE GADGET LAB TERMINAL v2.0.11
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Available commands:
  help              Show this help message
  whoami            Display current Lab Member identity
  ls                List files in current directory
  cat <file>        Read a file
  divergence        Show current world line divergence
  worldline         Display world line information
  access sern       Attempt SERN mainframe connection
  decrypt           Attempt to decrypt SERN files
  ping ibm5100      Ping the IBN 5100
  sudo make time-machine
                    Attempt to build a time machine
  clear             Clear terminal
  exit              Exit terminal session
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
El Psy Kongroo.`,
        isSuccess: true,
      };

    case "whoami":
      return {
        output: `Lab Member #${String(memberNum).padStart(3, "0")} — ${nickname}
Role: ${memberNum <= 8 ? "Core Lab Member" : "Associate Lab Member"}
Clearance: ${memberNum === 1 ? "LEVEL-9 (Mad Scientist)" : "LEVEL-" + Math.min(memberNum, 8)}
Status: ACTIVE
World Line Access: CONFIRMED`,
        isSuccess: true,
      };

    case "ls":
      return {
        output: "d-mails/    world_lines/    lab_notes.txt    okabe_journal.enc    future_gadgets/",
        isSuccess: true,
      };

    case "divergence":
      return {
        output: `Current World Line Divergence: ${divergence.toFixed(6)}%
Attractor Field: ${divergence < 1 ? "ALPHA" : "BETA"}
Status: ${Math.abs(divergence - DIVERGENCE.STEINS_GATE) < 0.000001
  ? "⚡ STEINS;GATE — THE ONE TRUE WORLD LINE"
  : divergence < 1
    ? "SERN completes time travel in this field."
    : "Above 1.000000 — SERN dominance zone."}
IBN 5100: ${divergence < 0.571024 ? "NOT FOUND" : "LOCATED"}`,
        isSuccess: true,
      };

    case "worldline":
      return {
        output: `World Line Analysis
━━━━━━━━━━━━━━━━━━━
Alpha Attractor Field:  0.000000% – 0.999999%
Steins;Gate:            1.048596%  ← TARGET
Beta Attractor Field:   1.000001% – 9.999999%
Current:                ${divergence.toFixed(6)}%
Distance to S;G:        ${Math.abs(divergence - DIVERGENCE.STEINS_GATE).toFixed(6)}%
Reading Steiner:        ${memberNum === 1 ? "ACTIVE" : "DORMANT"}`,
        isSuccess: true,
      };

    case "access sern":
      return {
        output: `Connecting to SERN mainframe...
> Routing through CERN proxy...
> Bypassing firewall layer 1... OK
> Bypassing firewall layer 2... OK
> Decrypting access token...
> SERN MAINFRAME — CLASSIFIED ACCESS
> Welcome to the Organisation.

WARNING: All actions monitored.
Type "ls" to list classified files.
Type "exit" to disconnect.`,
        newState:  "sern-access",
        isSuccess: true,
      };

    case "decrypt":
      return {
        output: `Attempting decryption of SERN files...
[████████░░░░░░░░░░░░] 40%
> AES-256 detected. Trying brute force...
[████████████░░░░░░░░] 60%
> IBN 5100 required for full decryption.
[█████████████░░░░░░░] 65%
> PARTIAL DECRYPT:
  "...the jellyman report confirms... convergence at...
   ...lab member 001 must not reach 1.048596..."
> Encryption too strong. Further access denied.
[Connection terminated by remote host]`,
        isSuccess: false,
      };

    case "ping ibm5100":
      return {
        output: `PING IBN5100.futuregadgetlab.jp (192.168.0.50)
64 bytes from 192.168.0.50: icmp_seq=1 ttl=64 time=0.337 ms
64 bytes from 192.168.0.50: icmp_seq=2 ttl=64 time=0.048 ms
64 bytes from 192.168.0.50: icmp_seq=3 ttl=64 time=0.571 ms
64 bytes from 192.168.0.50: icmp_seq=4 ttl=64 time=1.048 ms
--- IBN5100 ping statistics ---
4 packets transmitted, 4 received, 0% packet loss
IBN 5100 is ONLINE and ready for temporal computation.`,
        isSuccess: true,
      };

    case "sudo make time-machine":
      return {
        output: `sudo: requesting elevated privileges...
sudo: Lab Member #${String(memberNum).padStart(3, "0")} authenticated.
make: Entering directory '/home/lab/time-machine'
CC      src/temporal_core.c
CC      src/divergence_engine.c
CC      src/dmail_compressor.c
LD      bin/time_machine
make: Nothing to be done for 'time-machine'.
WARNING: Time machine already exists. Check the rooftop.
         (It's disguised as a satellite dish.)`,
        isSuccess: true,
      };

    case "cat lab_notes.txt":
    case "cat okabe_journal.enc":
    case "cat future_gadgets/fg-08.txt":
      return {
        output: LAB_FILES[cmd.replace("cat ", "")] ?? `cat: file not found`,
        isSuccess: true,
      };

    case "clear":
      return { output: "__CLEAR__", isSuccess: true };

    case "exit":
    case "logout":
      return {
        output: "Session terminated.\nEl Psy Kongroo.",
        isSuccess: true,
      };

    default:
      if (raw.startsWith("cat ")) {
        return {
          output:    `cat: ${raw.slice(4)}: No such file or directory`,
          isSuccess: false,
        };
      }
      return {
        output:    `Command not found: ${raw}\nType "help" for available commands.`,
        isSuccess: false,
      };
  }
}

// ---------------------------------------------------------------------------
// File contents
// ---------------------------------------------------------------------------

const SERN_FILES: Record<string, string> = {
  "operation_urd.txt": `[SERN — CLASSIFIED — OPERATION CODENAME: URD]
Objective: Eliminate all timelines where SERN fails to achieve
           monopoly on time travel technology.
Method:    Intercept D-Mail transmissions via LHC network.
           Neutralize anomalous Lab Members in Alpha field.
Status:    ONGOING
Threat:    Lab Member #001 (Hououin Kyouma) — PRIORITY TARGET
Note:      The existence of the Steins;Gate line must be suppressed.`,

  "jellyman_report.txt": `[JELLYMAN COEFFICIENT REPORT — INTERNAL]
Early time travel attempts resulted in subject matter
being merged with surrounding environment at destination.
The Jellyman Effect: 100% fatality rate in 3% of test cases.
Current solution: Compressed data transmission (D-Mail protocol).
Human time travel without a TARU: IMPOSSIBLE without divergence ≥1.0%.`,

  "lab_member_db.txt": `[LAB MEMBER DATABASE — ENCRYPTED EXCERPT]
001 — Okabe Rintaro     — STATUS: ACTIVE — THREAT: CRITICAL
002 — Shiina Mayuri     — STATUS: ACTIVE — THREAT: NONE
003 — Hashida Itaru     — STATUS: ACTIVE — THREAT: HIGH (hacking)
004 — Makise Kurisu     — STATUS: ACTIVE — THREAT: CRITICAL (time travel theory)
--- FURTHER RECORDS REDACTED ---`,

  "reading_steiner.enc": `[ENCRYPTED — RSA-4096]
Hs9xK2mP... [DECRYPTION FAILED]
Partial decrypt: "...the Reading Steiner ability allows retention of
memories across world line changes. Only Lab Member #001..."
[REMAINDER CORRUPTED]`,
};

const LAB_FILES: Record<string, string> = {
  "lab_notes.txt": `Future Gadget Lab — Internal Notes
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Future Gadget #1:  Big Shaker (broken)
Future Gadget #2:  Bit Particle Cannon (dangerous)
Future Gadget #3:  Org-pita (useless)
Future Gadget #4:  Mr. Braun Activator
Future Gadget #5:  Pinpoint Positioning
Future Gadget #6:  Divergence Meter ← WE HAVE ONE
Future Gadget #7:  Paper Airplane Throw Arm
Future Gadget #8:  Phone Microwave (Name TBD) ← OPERATIONAL
Note: SERN may have intercepted our D-Mail transmissions.
      Switching to encrypted channel. — Okabe R.`,

  "future_gadgets/fg-08.txt": `Future Gadget #8 — Phone Microwave (Name Subject to Change)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Type: Temporal Message Transmitter
Catalyst: Gel-banana (temporal ionization)
Power: Modified consumer microwave + SERN relay (unwitting)
Range: Past only (future transmission: see Time Leap Machine)
Risk: SERN monitors all transmissions. Use encrypted mode.
Status: OPERATIONAL`,
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TerminalPage() {
  const { data: session }          = useSession();
  const [termState, setTermState]  = useState<TerminalState>("locked");
  const [history, setHistory]      = useState<TerminalCommand[]>([]);
  const [input, setInput]          = useState("");
  const [cmdHistory, setCmdHistory]= useState<string[]>([]);
  const [historyIdx, setHistoryIdx]= useState(-1);
  const [currentDiv, setCurrentDiv]= useState<number>(DIVERGENCE.INITIAL);
  const outputRef                  = useRef<HTMLDivElement>(null);
  const inputRef                   = useRef<HTMLInputElement>(null);

  const [playBeep]  = useSound(SOUNDS.TERMINAL_BEEP, { volume: 0.3 });
  const [playAlert] = useSound(SOUNDS.SERN_ALERT,    { volume: 0.5 });

  // Focus input on click anywhere in terminal
  useEffect(() => {
    const fetchDiv = async () => {
      try {
        const res  = await fetch("/api/divergence");
        const data = await res.json() as { data: { value: number } };
        setCurrentDiv(data.data.value);
      } catch { /* silent */ }
    };
    void fetchDiv();
  }, []);

  // Auto-scroll
  useEffect(() => {
    outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight, behavior: "smooth" });
  }, [history]);

  // Initial boot message
  useEffect(() => {
    const boot: TerminalCommand[] = [
      {
        input:     "",
        output:    `SERN TERMINAL ACCESS POINT v4.0.2\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n[${new Date().toISOString()}]\nCONNECTION ESTABLISHED\nThis terminal is monitored by SERN.\nAll access attempts are logged.\n\nPassphrase required to proceed.`,
        isSuccess: true,
        timestamp: new Date().toISOString(),
      },
    ];
    setHistory(boot);
  }, []);

  // -------------------------------------------------------------------------
  // Submit command
  // -------------------------------------------------------------------------

  const handleSubmit = () => {
    const raw = input.trim();
    if (!raw) return;

    const nickname  = session?.user.nickname  ?? "Unknown";
    const memberNum = session?.user.memberNumber ?? 0;

    const result = processCommand(raw, termState, currentDiv, nickname, memberNum);

    // Handle clear
    if (result.output === "__CLEAR__") {
      setHistory([]);
      setInput("");
      return;
    }

    if (result.newState) {
      setTermState(result.newState);
      if (result.newState === "sern-access") playAlert();
    }

    const cmd: TerminalCommand = {
      input:     raw,
      output:    result.output,
      isSuccess: result.isSuccess,
      timestamp: new Date().toISOString(),
    };

    setHistory((prev) => [...prev, cmd]);
    setCmdHistory((prev) => [raw, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    setInput("");
    playBeep();

    // Log to server
    void fetch("/api/terminal/log", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ command: raw, isSuccess: result.isSuccess }),
    }).catch(() => {/* silent */});
  };

  // -------------------------------------------------------------------------
  // Keyboard — history navigation
  // -------------------------------------------------------------------------

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSubmit();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const nextIdx = Math.min(historyIdx + 1, cmdHistory.length - 1);
      setHistoryIdx(nextIdx);
      setInput(cmdHistory[nextIdx] ?? "");
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const nextIdx = Math.max(historyIdx - 1, -1);
      setHistoryIdx(nextIdx);
      setInput(nextIdx === -1 ? "" : (cmdHistory[nextIdx] ?? ""));
    }
    if (e.key === "Tab") {
      e.preventDefault();
      // Autocomplete
      const matches = TERMINAL_COMMANDS.filter((c) => c.startsWith(input.toLowerCase()));
      if (matches.length === 1) setInput(matches[0]!);
    }
  };

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const divColor      = getDivergenceColor(currentDiv);
  const promptColor   = termState === "sern-access" ? "#c8102e" : "#00ff00";
  const promptSymbol  = termState === "sern-access" ? "SERN@mainframe:~$" : "lab@fg-lab:~$";
  const statusLabel   = termState === "locked"      ? "LOCKED"
                      : termState === "sern-access" ? "SERN ACCESS"
                      : "UNLOCKED";
  const statusColor   = termState === "locked"      ? "#555555"
                      : termState === "sern-access" ? "#c8102e"
                      : "#00ff00";

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="max-w-5xl mx-auto space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-xs text-crt-600 tracking-widest mb-1">
            CLASSIFIED ACCESS
          </p>
          <h1 className="font-pixel text-lg text-neon-500 text-glow-green flex items-center gap-3">
            <Terminal className="w-5 h-5" />
            SERN TERMINAL
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {/* Divergence */}
          <div
            className="px-3 py-1.5 border font-mono text-xs"
            style={{ borderColor: `${divColor}44`, color: divColor }}
          >
            {currentDiv.toFixed(6)}%
          </div>

          {/* Status indicator */}
          <div
            className="flex items-center gap-2 px-3 py-1.5 border"
            style={{ borderColor: `${statusColor}44` }}
          >
            {termState === "locked"
              ? <Lock   className="w-3 h-3" style={{ color: statusColor }} />
              : <Unlock className="w-3 h-3" style={{ color: statusColor }} />
            }
            <span
              className="font-pixel text-[9px] tracking-widest"
              style={{ color: statusColor }}
            >
              {statusLabel}
            </span>
          </div>
        </div>
      </div>

      {/* SERN warning banner */}
      <AnimatePresence>
        {termState === "sern-access" && (
          <motion.div
            className="flex items-center gap-3 p-3 border border-sern-500/40 bg-sern-950/20"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{    opacity: 0, height: 0 }}
          >
            <AlertTriangle className="w-4 h-4 text-sern-400 shrink-0" />
            <p className="font-mono text-xs text-sern-400">
              WARNING: You are connected to the SERN mainframe.
              All commands are being monitored and logged by the Organisation.
              Type "exit" to disconnect.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Terminal window */}
      <div
        className="border font-mono text-sm"
        style={{
          borderColor: `${promptColor}33`,
          background:  "#020202",
          boxShadow:   `inset 0 0 30px ${promptColor}05, 0 0 20px ${promptColor}11`,
        }}
        onClick={() => inputRef.current?.focus()}
      >
        {/* Title bar */}
        <div
          className="flex items-center gap-3 px-4 py-2 border-b"
          style={{ borderColor: `${promptColor}22` }}
        >
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sern-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
            <span className="w-2.5 h-2.5 rounded-full bg-neon-800" />
          </div>
          <span className="font-mono text-[10px] text-crt-700 tracking-widest">
            {promptSymbol}
          </span>
        </div>

        {/* Output */}
        <div
          ref={outputRef}
          className="p-4 space-y-3 overflow-y-auto terminal-scroll"
          style={{ height: "420px" }}
        >
          {history.map((cmd, i) => (
            <div key={i} className="space-y-1">
              {/* Command echo */}
              {cmd.input && (
                <div className="flex items-center gap-2">
                  <span style={{ color: promptColor }} className="shrink-0 select-none">
                    {promptSymbol}
                  </span>
                  <span className="text-neon-400">{cmd.input}</span>
                </div>
              )}
              {/* Output */}
              <pre
                className={`
                  whitespace-pre-wrap leading-relaxed text-xs pl-0
                  ${cmd.isSuccess ? "text-neon-600" : "text-sern-500"}
                  ${!cmd.input ? "text-crt-500" : ""}
                `}
              >
                {cmd.output}
              </pre>
            </div>
          ))}

          {/* Input line */}
          <div className="flex items-center gap-2">
            <span style={{ color: promptColor }} className="shrink-0 select-none">
              {promptSymbol}
            </span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              className="flex-1 bg-transparent border-none outline-none text-neon-400 caret-neon-500"
              style={{ color: "#00ff00", caretColor: promptColor }}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder=""
              aria-label="Terminal input"
            />
            <span
              className="animate-blink select-none text-base leading-none"
              style={{ color: promptColor }}
            >
              █
            </span>
          </div>
        </div>
      </div>

      {/* Quick commands */}
      <div>
        <p className="font-pixel text-[9px] text-crt-700 tracking-widest mb-2">
          QUICK COMMANDS
        </p>
        <div className="flex flex-wrap gap-2">
          {(termState === "locked"
            ? ["help"]
            : ["help", "whoami", "divergence", "worldline", "ls", "ping ibm5100", "access sern", "clear"]
          ).map((cmd) => (
            <button
              key={cmd}
              onClick={() => { setInput(cmd); inputRef.current?.focus(); }}
              className="px-3 py-1 font-mono text-[10px] border border-neon-900/40
                text-crt-600 hover:text-neon-500 hover:border-neon-800/60
                transition-all duration-150"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      <p className="font-mono text-[10px] text-crt-800">
        ↑↓ Navigate history · Tab Autocomplete · Enter Execute
      </p>
    </div>
  );
}
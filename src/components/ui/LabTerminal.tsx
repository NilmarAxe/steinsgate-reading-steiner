"use client";

// =============================================================================
// src/components/ui/LabTerminal.tsx
// Lab Terminal — Reusable Console UI Component
// Typewriter output, command input, history navigation,
// custom prompt, multiple themes and display modes.
// El Psy Kongroo.
// =============================================================================

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useCallback,
  KeyboardEvent,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSound }                from "use-sound";
import { Terminal, Copy, RotateCcw, Minimize2, Maximize2 } from "lucide-react";

import { SOUNDS }                  from "@/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TerminalTheme = "green" | "amber" | "red" | "blue" | "white";

export interface TerminalLine {
  id:        string;
  content:   string;
  type:      "output" | "input" | "error" | "success" | "system" | "dim";
  /** If true, content is typed character by character */
  typewriter?: boolean;
  /** ms per character (default 30) */
  typeSpeed?: number;
}

export interface LabTerminalProps {
  /** Lines to display on mount */
  initialLines?:     TerminalLine[];
  /** Prompt prefix */
  prompt?:           string;
  /** Color theme */
  theme?:            TerminalTheme;
  /** Allow user input */
  interactive?:      boolean;
  /** Callback when user submits a command */
  onCommand?:        (cmd: string) => void | Promise<void>;
  /** Placeholder for input field */
  placeholder?:      string;
  /** Max lines to keep in buffer */
  maxLines?:         number;
  /** Terminal title in title bar */
  title?:            string;
  /** Height in px or CSS string */
  height?:           number | string;
  /** Allow copy button */
  allowCopy?:        boolean;
  /** Allow clear button */
  allowClear?:       boolean;
  /** Show line numbers */
  showLineNumbers?:  boolean;
  /** Auto-scroll to bottom on new lines */
  autoScroll?:       boolean;
  className?:        string;
}

export interface LabTerminalHandle {
  /** Append one or more lines programmatically */
  writeLine:  (line: Omit<TerminalLine, "id">) => void;
  writeLines: (lines: Omit<TerminalLine, "id">[]) => void;
  /** Clear all lines */
  clear:      () => void;
  /** Focus the input */
  focus:      () => void;
  /** Get all current lines */
  getLines:   () => TerminalLine[];
}

// ---------------------------------------------------------------------------
// Theme config
// ---------------------------------------------------------------------------

const THEME_CONFIG: Record<TerminalTheme, {
  primary:  string;
  dim:      string;
  error:    string;
  success:  string;
  system:   string;
  prompt:   string;
  bg:       string;
  border:   string;
  cursor:   string;
}> = {
  green: {
    primary: "#00ff00",
    dim:     "#004400",
    error:   "#c8102e",
    success: "#00ff00",
    system:  "#555555",
    prompt:  "#00cc00",
    bg:      "#020202",
    border:  "rgba(0,255,0,0.2)",
    cursor:  "#00ff00",
  },
  amber: {
    primary: "#ffcc00",
    dim:     "#664400",
    error:   "#c8102e",
    success: "#ffcc00",
    system:  "#555555",
    prompt:  "#cc9900",
    bg:      "#020100",
    border:  "rgba(255,204,0,0.2)",
    cursor:  "#ffcc00",
  },
  red: {
    primary: "#c8102e",
    dim:     "#440005",
    error:   "#ff4444",
    success: "#00ff00",
    system:  "#555555",
    prompt:  "#8b0020",
    bg:      "#020001",
    border:  "rgba(200,16,46,0.2)",
    cursor:  "#c8102e",
  },
  blue: {
    primary: "#3b82f6",
    dim:     "#1e3a8a",
    error:   "#c8102e",
    success: "#00ff00",
    system:  "#555555",
    prompt:  "#2563eb",
    bg:      "#010208",
    border:  "rgba(59,130,246,0.2)",
    cursor:  "#3b82f6",
  },
  white: {
    primary: "#e0e0e0",
    dim:     "#555555",
    error:   "#c8102e",
    success: "#00ff00",
    system:  "#444444",
    prompt:  "#b0b0b0",
    bg:      "#050505",
    border:  "rgba(200,200,200,0.15)",
    cursor:  "#e0e0e0",
  },
};

// ---------------------------------------------------------------------------
// Typewriter hook
// ---------------------------------------------------------------------------

function useTypewriter(
  text:     string,
  enabled:  boolean,
  speed:    number,
  onDone?:  () => void
) {
  const [displayed, setDisplayed] = useState(enabled ? "" : text);
  const indexRef                  = useRef(0);
  const timerRef                  = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!enabled) { setDisplayed(text); return; }

    indexRef.current = 0;
    setDisplayed("");

    const tick = () => {
      if (indexRef.current < text.length) {
        setDisplayed((prev) => prev + text[indexRef.current]);
        indexRef.current++;
        timerRef.current = setTimeout(tick, speed);
      } else {
        onDone?.();
      }
    };

    timerRef.current = setTimeout(tick, speed);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, enabled, speed]);

  return displayed;
}

// ---------------------------------------------------------------------------
// Terminal line renderer
// ---------------------------------------------------------------------------

function TerminalLineView({
  line,
  theme,
  lineNumber,
  showLineNumbers,
}: {
  line:            TerminalLine;
  theme:           typeof THEME_CONFIG[TerminalTheme];
  lineNumber:      number;
  showLineNumbers: boolean;
}) {
  const typeSpeed = line.typeSpeed ?? 30;
  const displayed = useTypewriter(
    line.content,
    line.typewriter === true,
    typeSpeed
  );

  const color = {
    output:  theme.primary,
    input:   theme.prompt,
    error:   theme.error,
    success: theme.success,
    system:  theme.system,
    dim:     theme.dim,
  }[line.type];

  return (
    <motion.div
      className="flex gap-3 min-w-0"
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.1 }}
    >
      {/* Line number */}
      {showLineNumbers && (
        <span
          className="font-mono text-xs shrink-0 select-none tabular-nums"
          style={{ color: theme.system, minWidth: "2.5rem", textAlign: "right" }}
        >
          {String(lineNumber).padStart(3, "0")}
        </span>
      )}

      {/* Content */}
      <pre
        className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words flex-1 min-w-0"
        style={{ color, margin: 0 }}
      >
        {line.typewriter ? displayed : line.content}
        {line.typewriter && displayed !== line.content && (
          <span style={{ color: theme.cursor }} className="animate-blink">█</span>
        )}
      </pre>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const LabTerminal = forwardRef<LabTerminalHandle, LabTerminalProps>(
  function LabTerminal(
    {
      initialLines   = [],
      prompt         = "lab@fg-lab:~$",
      theme:         themeName = "green",
      interactive    = true,
      onCommand,
      placeholder    = "",
      maxLines       = 500,
      title          = "FUTURE GADGET LAB TERMINAL",
      height         = 400,
      allowCopy      = true,
      allowClear     = true,
      showLineNumbers = false,
      autoScroll     = true,
      className      = "",
    },
    ref
  ) {
    const theme                     = THEME_CONFIG[themeName];
    const [lines, setLines]         = useState<TerminalLine[]>(
      initialLines.map((l, i) => ({ ...l, id: `init-${i}` }))
    );
    const [input, setInput]         = useState("");
    const [cmdHistory, setCmdHistory] = useState<string[]>([]);
    const [histIdx, setHistIdx]     = useState(-1);
    const [isMinimized, setIsMinimized] = useState(false);
    const [copied, setCopied]       = useState(false);

    const outputRef                 = useRef<HTMLDivElement>(null);
    const inputRef                  = useRef<HTMLInputElement>(null);
    const lineCountRef              = useRef(initialLines.length);

    const [playBeep]  = useSound(SOUNDS.TERMINAL_BEEP,  { volume: 0.15 });

    // -----------------------------------------------------------------------
    // Imperative handle
    // -----------------------------------------------------------------------

    useImperativeHandle(ref, () => ({
      writeLine(line) {
        const id = `line-${++lineCountRef.current}-${Date.now()}`;
        setLines((prev) => {
          const next = [...prev, { ...line, id }];
          return next.length > maxLines ? next.slice(-maxLines) : next;
        });
      },
      writeLines(newLines) {
        setLines((prev) => {
          const additions = newLines.map((l, i) => ({
            ...l,
            id: `line-${++lineCountRef.current}-${Date.now()}-${i}`,
          }));
          const next = [...prev, ...additions];
          return next.length > maxLines ? next.slice(-maxLines) : next;
        });
      },
      clear() { setLines([]); },
      focus() { inputRef.current?.focus(); },
      getLines() { return lines; },
    }), [lines, maxLines]);

    // -----------------------------------------------------------------------
    // Auto-scroll
    // -----------------------------------------------------------------------

    useEffect(() => {
      if (!autoScroll || !outputRef.current) return;
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }, [lines, autoScroll]);

    // -----------------------------------------------------------------------
    // Submit command
    // -----------------------------------------------------------------------

    const handleSubmit = useCallback(async () => {
      const cmd = input.trim();
      if (!cmd) return;

      // Echo command
      const id = `line-${++lineCountRef.current}-${Date.now()}`;
      setLines((prev) => {
        const next = [
          ...prev,
          { id, content: `${prompt} ${cmd}`, type: "input" as const },
        ];
        return next.length > maxLines ? next.slice(-maxLines) : next;
      });

      setCmdHistory((prev) => [cmd, ...prev.slice(0, 49)]);
      setHistIdx(-1);
      setInput("");
      playBeep();

      await onCommand?.(cmd);
    }, [input, prompt, maxLines, playBeep, onCommand]);

    // -----------------------------------------------------------------------
    // Keyboard navigation
    // -----------------------------------------------------------------------

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        void handleSubmit();
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        const next = Math.min(histIdx + 1, cmdHistory.length - 1);
        setHistIdx(next);
        setInput(cmdHistory[next] ?? "");
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = Math.max(histIdx - 1, -1);
        setHistIdx(next);
        setInput(next === -1 ? "" : (cmdHistory[next] ?? ""));
      }
      if (e.key === "l" && e.ctrlKey) {
        e.preventDefault();
        setLines([]);
      }
    };

    // -----------------------------------------------------------------------
    // Copy to clipboard
    // -----------------------------------------------------------------------

    const handleCopy = async () => {
      const text = lines.map((l) => l.content).join("\n");
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    };

    // -----------------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------------

    return (
      <div
        className={`flex flex-col border font-mono ${className}`}
        style={{
          background:  theme.bg,
          borderColor: theme.border,
          boxShadow:   `inset 0 0 30px ${theme.primary}05, 0 0 20px ${theme.primary}0a`,
        }}
        onClick={() => inputRef.current?.focus()}
      >
        {/* Title bar */}
        <div
          className="flex items-center justify-between px-4 py-2 border-b shrink-0"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-3">
            {/* Traffic lights */}
            <div className="flex gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sern-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-700" />
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: theme.dim }} />
            </div>
            <Terminal
              className="w-3 h-3"
              style={{ color: theme.system }}
            />
            <span
              className="text-[10px] tracking-widest"
              style={{ color: theme.system }}
            >
              {title}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {allowCopy && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); void handleCopy(); }}
                className="p-1 transition-colors"
                style={{ color: theme.system }}
                title="Copy output"
              >
                <Copy className="w-3 h-3" />
                {copied && (
                  <span className="sr-only">Copied!</span>
                )}
              </button>
            )}
            {allowClear && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setLines([]); }}
                className="p-1 transition-colors"
                style={{ color: theme.system }}
                title="Clear terminal"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setIsMinimized((v) => !v); }}
              className="p-1 transition-colors"
              style={{ color: theme.system }}
              title={isMinimized ? "Expand" : "Minimize"}
            >
              {isMinimized
                ? <Maximize2 className="w-3 h-3" />
                : <Minimize2 className="w-3 h-3" />
              }
            </button>
          </div>
        </div>

        {/* Body */}
        <AnimatePresence>
          {!isMinimized && (
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: typeof height === "number" ? height : height }}
              exit={{    height: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col overflow-hidden"
              style={{ height }}
            >
              {/* Output */}
              <div
                ref={outputRef}
                className="flex-1 overflow-y-auto p-4 space-y-0.5 terminal-scroll"
                style={{ minHeight: 0 }}
              >
                {lines.length === 0 ? (
                  <p
                    className="text-xs"
                    style={{ color: theme.system }}
                  >
                    Terminal ready.
                    <span
                      className="ml-1 animate-blink"
                      style={{ color: theme.cursor }}
                    >
                      █
                    </span>
                  </p>
                ) : (
                  lines.map((line, i) => (
                    <TerminalLineView
                      key={line.id}
                      line={line}
                      theme={theme}
                      lineNumber={i + 1}
                      showLineNumbers={showLineNumbers}
                    />
                  ))
                )}
              </div>

              {/* Input row */}
              {interactive && (
                <div
                  className="flex items-center gap-2 px-4 py-3 border-t shrink-0"
                  style={{ borderColor: theme.border }}
                >
                  <span
                    className="text-xs shrink-0 select-none"
                    style={{ color: theme.prompt }}
                  >
                    {prompt}
                  </span>
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="flex-1 bg-transparent border-none outline-none text-xs"
                    style={{
                      color:       theme.primary,
                      caretColor:  theme.cursor,
                      fontFamily:  "var(--font-vt323), monospace",
                    }}
                  />
                  <span
                    className="animate-blink text-base select-none leading-none"
                    style={{ color: theme.cursor }}
                  >
                    █
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }
);

LabTerminal.displayName = "LabTerminal";
export default LabTerminal;
"use client";

// =============================================================================
// src/components/features/DMailComposer.tsx
// D-Mail Composer — Temporal Messaging Interface
// Standalone composer embeddable anywhere in the Lab.
// Handles form state, validation, divergence preview and API submission.
// El Psy Kongroo.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence }                  from "framer-motion";
import { useForm }                                  from "react-hook-form";
import { zodResolver }                              from "@hookform/resolvers/zod";
import { z }                                        from "zod";
import { useSound }                                 from "use-sound";
import {
  Send,
  Lock,
  Unlock,
  Zap,
  Clock,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ChevronDown,
  User,
  X,
}                                                   from "lucide-react";

import { DIVERGENCE, SOUNDS, RATE_LIMITS }           from "@/constants";
import { getDivergenceColor }                        from "@/constants";
import type { LabMemberSummary }                     from "@/types";

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const dMailSchema = z.object({
  subject:         z.string().min(1, "Subject required").max(120),
  content:         z.string().min(1, "Content required").max(2000),
  recipientId:     z.string().optional(),
  targetTimestamp: z.string().optional(),
  isEncrypted:     z.boolean().default(false),
  selfDestructs:   z.boolean().default(false),
  destructAt:      z.string().optional(),
}).refine(
  (d) => !d.selfDestructs || !!d.destructAt,
  { message: "Set a destruction time for self-destructing D-Mails", path: ["destructAt"] }
);

type DMailFormData = z.infer<typeof dMailSchema>;

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface DMailComposerProps {
  /** Pre-fill subject */
  defaultSubject?:    string;
  /** Pre-fill content */
  defaultContent?:    string;
  /** Pre-select recipient */
  defaultRecipientId?:string;
  /** Current divergence value */
  currentDivergence?: number;
  /** Called when D-Mail is sent successfully */
  onSent?:            (dmailId: string, newDivergence: number) => void;
  /** Called on cancel */
  onCancel?:          () => void;
  /** Show cancel button */
  showCancel?:        boolean;
  /** Compact mode — hides some advanced options */
  compact?:           boolean;
  className?:         string;
}

// ---------------------------------------------------------------------------
// Recipient selector
// ---------------------------------------------------------------------------

function RecipientSelector({
  value,
  onChange,
  members,
  loading,
}: {
  value:    string;
  onChange: (id: string) => void;
  members:  LabMemberSummary[];
  loading:  boolean;
}) {
  const [open, setOpen]     = useState(false);
  const [query, setQuery]   = useState("");
  const dropRef             = useRef<HTMLDivElement>(null);
  const selected            = members.find((m) => m.id === value);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = members.filter((m) =>
    query === "" ||
    m.nickname.toLowerCase().includes(query.toLowerCase()) ||
    String(m.memberNumber).includes(query)
  );

  return (
    <div className="relative" ref={dropRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 input-lab text-left"
        disabled={loading}
      >
        <div className="flex items-center gap-2 min-w-0">
          <User className="w-3.5 h-3.5 text-crt-600 shrink-0" />
          {selected ? (
            <span className="font-mono text-sm text-neon-400 truncate">
              #{String(selected.memberNumber).padStart(3, "0")} {selected.nickname}
            </span>
          ) : (
            <span className="font-mono text-sm text-crt-700">
              — Broadcast to the past —
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {selected && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onChange(""); setQuery(""); }}
              className="text-crt-600 hover:text-sern-400 transition-colors p-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <ChevronDown
            className="w-3.5 h-3.5 text-crt-600 transition-transform"
            style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
          />
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute top-full left-0 right-0 z-50 mt-1 border border-neon-900/50 bg-lab-900 overflow-hidden"
            initial={{ opacity: 0, y: -4, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{    opacity: 0, y: -4, height: 0 }}
            transition={{ duration: 0.15 }}
          >
            {/* Search */}
            <div className="p-2 border-b border-neon-900/30">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search members..."
                className="w-full bg-transparent text-xs font-mono text-neon-400 outline-none placeholder:text-crt-700"
                autoFocus
              />
            </div>

            {/* List */}
            <div className="max-h-48 overflow-y-auto">
              {/* Broadcast option */}
              <button
                type="button"
                onClick={() => { onChange(""); setOpen(false); setQuery(""); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left
                  hover:bg-neon-950/20 transition-colors"
              >
                <span className="font-mono text-xs text-crt-600">— Broadcast to the past —</span>
              </button>

              {filtered.length === 0 ? (
                <p className="px-3 py-2 font-mono text-xs text-crt-700">
                  No members found.
                </p>
              ) : (
                filtered.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { onChange(m.id); setOpen(false); setQuery(""); }}
                    className={`
                      w-full flex items-center gap-3 px-3 py-2 text-left
                      hover:bg-neon-950/20 transition-colors
                      ${value === m.id ? "bg-neon-950/30" : ""}
                    `}
                  >
                    <span className="member-badge shrink-0">
                      #{String(m.memberNumber).padStart(3, "0")}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-mono text-xs text-neon-500 truncate">{m.nickname}</p>
                      <p className="font-mono text-[10px] text-crt-600">{m.title}</p>
                    </div>
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        background: m.isOnline ? "#00ff00" : "#333",
                        boxShadow:  m.isOnline ? "0 0 4px #00ff00" : "none",
                      }}
                    />
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Divergence preview bar
// ---------------------------------------------------------------------------

function DivergencePreview({
  current,
  shift,
}: {
  current: number;
  shift:   number;
}) {
  const next         = current + shift;
  const currentColor = getDivergenceColor(current);
  const nextColor    = getDivergenceColor(next);

  return (
    <div className="grid grid-cols-2 gap-3 p-3 border border-neon-900/30 bg-lab-900/50">
      <div>
        <p className="font-mono text-[10px] text-crt-600 tracking-widest mb-0.5">CURRENT</p>
        <p className="font-diverge text-base tabular-nums" style={{ color: currentColor }}>
          {current.toFixed(6)}%
        </p>
      </div>
      <div>
        <p className="font-mono text-[10px] text-crt-600 tracking-widest mb-0.5">AFTER SEND</p>
        <p className="font-diverge text-base tabular-nums" style={{ color: nextColor }}>
          {next.toFixed(6)}%
        </p>
      </div>
      {/* Gradient bar */}
      <div className="col-span-2 space-y-1">
        <div
          className="h-1 w-full"
          style={{ background: `linear-gradient(90deg, ${currentColor}, ${nextColor})` }}
        />
        <p className="font-mono text-[10px] text-crt-700">
          Shift: +{shift.toFixed(6)}%
          {Math.abs(next - DIVERGENCE.STEINS_GATE) < Math.abs(current - DIVERGENCE.STEINS_GATE) &&
            <span className="text-amber-600 ml-2">← Closer to Steins;Gate</span>
          }
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toggle option
// ---------------------------------------------------------------------------

function ToggleOption({
  checked,
  onChange,
  icon,
  label,
  description,
  activeColor = "#00ff00",
  disabled,
}: {
  checked:      boolean;
  onChange:     (v: boolean) => void;
  icon:         React.ReactNode;
  label:        string;
  description:  string;
  activeColor?: string;
  disabled?:    boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      className={`
        flex items-center gap-3 p-3 border text-left w-full
        transition-all duration-200
        ${disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}
      `}
      style={{
        borderColor: checked ? `${activeColor}44` : "#1a1a1a",
        background:  checked ? `${activeColor}08` : "transparent",
      }}
    >
      <span style={{ color: checked ? activeColor : "#555" }}>{icon}</span>
      <div className="flex-1 min-w-0">
        <p
          className="font-pixel text-[9px] tracking-widest leading-tight"
          style={{ color: checked ? activeColor : "#555" }}
        >
          {label}
        </p>
        <p className="font-mono text-[10px] text-crt-600 mt-0.5">{description}</p>
      </div>
      {/* Pill toggle */}
      <div
        className="relative w-9 h-5 border shrink-0 transition-all"
        style={{ borderColor: checked ? activeColor : "#333" }}
      >
        <motion.div
          className="absolute top-0.5 bottom-0.5 w-4"
          style={{ background: checked ? activeColor : "#333" }}
          animate={{ left: checked ? "calc(100% - 18px)" : "2px" }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
        />
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function DMailComposer({
  defaultSubject     = "",
  defaultContent     = "",
  defaultRecipientId = "",
  currentDivergence  = DIVERGENCE.INITIAL,
  onSent,
  onCancel,
  showCancel         = false,
  compact            = false,
  className          = "",
}: DMailComposerProps) {
  const [members, setMembers]   = useState<LabMemberSummary[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [sending, setSending]   = useState(false);
  const [rateRemaining, setRateRemaining] = useState<number>(RATE_LIMITS.DMAIL_PER_HOUR);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const [playSend]  = useSound(SOUNDS.DMAIL_SEND,  { volume: 0.6 });
  const [playError] = useSound(SOUNDS.SERN_ALERT,  { volume: 0.4 });
  const sendingRef  = useRef(false);

  // -------------------------------------------------------------------------
  // Form
  // -------------------------------------------------------------------------

  const form = useForm<DMailFormData>({
    resolver: zodResolver(dMailSchema),
    defaultValues: {
      subject:         defaultSubject,
      content:         defaultContent,
      recipientId:     defaultRecipientId,
      isEncrypted:     false,
      selfDestructs:   false,
      targetTimestamp: "",
      destructAt:      "",
    },
  });

  const { watch, setValue, formState: { errors } } = form;
  const watchEncrypted    = watch("isEncrypted");
  const watchSelfDestruct = watch("selfDestructs");
  const watchContent      = watch("content") ?? "";
  const watchRecipientId  = watch("recipientId") ?? "";

  // -------------------------------------------------------------------------
  // Fetch members
  // -------------------------------------------------------------------------

  useEffect(() => {
    const fetch_ = async () => {
      try {
        const res  = await fetch("/api/members?pageSize=50");
        const data = await res.json() as { data: { data: LabMemberSummary[] } };
        setMembers(data.data.data ?? []);
      } catch { /* silent */ }
      finally { setLoadingMembers(false); }
    };
    void fetch_();
  }, []);

  // -------------------------------------------------------------------------
  // Submit
  // -------------------------------------------------------------------------

  const onSubmit = useCallback(async (data: DMailFormData) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/dmail", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          ...data,
          recipientId:     data.recipientId || undefined,
          targetTimestamp: data.targetTimestamp || undefined,
          destructAt:      data.destructAt || undefined,
        }),
      });

      const body = await res.json() as {
        error?: string;
        data?:  { dmail: { id: string }; newDivergence: number };
      };

      if (!res.ok) {
        playError();
        setFeedback({ type: "error", message: body.error ?? "Transmission failed." });

        // Extract rate limit from error
        if (res.status === 429) {
          setRateRemaining(0);
        }
        return;
      }

      playSend();
      setFeedback({
        type:    "success",
        message: `D-Mail transmitted. Divergence: ${body.data!.newDivergence.toFixed(6)}%`,
      });
      setRateRemaining((v) => Math.max(0, v - 1));
      form.reset({
        subject:         "",
        content:         "",
        recipientId:     "",
        isEncrypted:     false,
        selfDestructs:   false,
        targetTimestamp: "",
        destructAt:      "",
      });
      onSent?.(body.data!.dmail.id, body.data!.newDivergence);

    } catch {
      playError();
      setFeedback({ type: "error", message: "Temporal anomaly — transmission aborted." });
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }, [form, onSent, playSend, playError]);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className={`space-y-4 ${className}`}
    >
      {/* Divergence preview */}
      {!compact && (
        <DivergencePreview
          current={currentDivergence}
          shift={DIVERGENCE.DEFAULT_SHIFT}
        />
      )}

      {/* Rate limit indicator */}
      <div className="flex items-center justify-between">
        <p className="font-pixel text-[9px] text-neon-700 tracking-widest">
          COMPOSE D-MAIL
        </p>
        <p className="font-mono text-[10px] text-crt-600">
          {rateRemaining}/{RATE_LIMITS.DMAIL_PER_HOUR} remaining this hour
        </p>
      </div>

      {/* Feedback */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            className={`flex items-center gap-2 p-3 border font-mono text-sm
              ${feedback.type === "error"
                ? "border-sern-500/40 text-sern-400"
                : "border-neon-700/40 text-neon-400"}`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{    opacity: 0 }}
          >
            {feedback.type === "error"
              ? <AlertTriangle className="w-4 h-4 shrink-0" />
              : <CheckCircle   className="w-4 h-4 shrink-0" />
            }
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-auto text-crt-600 hover:text-crt-400"
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subject */}
      <FormField label="SUBJECT" error={errors.subject?.message}>
        <input
          {...form.register("subject")}
          type="text"
          placeholder="Message to my past self..."
          maxLength={120}
          className="input-lab w-full"
          disabled={sending}
        />
      </FormField>

      {/* Recipient */}
      <div className="space-y-1.5">
        <label className="block font-pixel text-[9px] text-neon-700 tracking-widest">
          RECIPIENT
        </label>
        <RecipientSelector
          value={watchRecipientId}
          onChange={(id) => setValue("recipientId", id)}
          members={members}
          loading={loadingMembers}
        />
      </div>

      {/* Target time */}
      {!compact && (
        <FormField label="TARGET TIME (optional)">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-crt-600" />
              <input
                {...form.register("targetTimestamp")}
                type="datetime-local"
                className="input-lab w-full pl-9"
                disabled={sending}
              />
            </div>
          </div>
        </FormField>
      )}

      {/* Content */}
      <FormField
        label={`CONTENT (${watchContent.length}/2000)`}
        error={errors.content?.message}
      >
        <textarea
          {...form.register("content")}
          rows={compact ? 4 : 6}
          maxLength={2000}
          placeholder={
            compact
              ? "Your message..."
              : "The gel-banana is in the microwave. Don't open the door.\nEl Psy Kongroo."
          }
          className="input-lab w-full resize-none"
          disabled={sending}
        />
      </FormField>

      {/* Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <ToggleOption
          checked={watchEncrypted}
          onChange={(v) => setValue("isEncrypted", v)}
          icon={watchEncrypted ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          label={watchEncrypted ? "ENCRYPTED" : "ENCRYPT"}
          description="SERN-proof transmission"
          activeColor="#00ff00"
          disabled={sending}
        />
        <ToggleOption
          checked={watchSelfDestruct}
          onChange={(v) => setValue("selfDestructs", v)}
          icon={<Zap className="w-3.5 h-3.5" />}
          label={watchSelfDestruct ? "SELF-DESTRUCT ON" : "SELF-DESTRUCT"}
          description="Auto-delete on delivery"
          activeColor="#c8102e"
          disabled={sending}
        />
      </div>

      {/* Self-destruct date */}
      <AnimatePresence>
        {watchSelfDestruct && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{    opacity: 0, height: 0 }}
          >
            <FormField
              label="DESTRUCTION TIME"
              error={errors.destructAt?.message}
            >
              <input
                {...form.register("destructAt")}
                type="datetime-local"
                className="input-lab w-full"
                disabled={sending}
              />
            </FormField>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action buttons */}
      <div className="flex gap-3">
        <motion.button
          type="submit"
          disabled={sending || rateRemaining === 0}
          className="
            flex-1 py-3 font-pixel text-[10px] tracking-widest
            border border-neon-500 text-neon-500
            hover:bg-neon-500 hover:text-lab-900
            disabled:opacity-30 disabled:cursor-not-allowed
            transition-all duration-200
            flex items-center justify-center gap-2
          "
          style={{ boxShadow: sending ? "none" : "0 0 12px rgba(0,255,0,0.2)" }}
          whileTap={sending ? {} : { scale: 0.98 }}
        >
          {sending ? (
            <><Loader2 className="w-3.5 h-3.5 animate-spin" /> TRANSMITTING...</>
          ) : rateRemaining === 0 ? (
            <><AlertTriangle className="w-3.5 h-3.5" /> RATE LIMITED</>
          ) : (
            <><Send className="w-3.5 h-3.5" /> SEND D-MAIL</>
          )}
        </motion.button>

        {showCancel && onCancel && (
          <motion.button
            type="button"
            onClick={onCancel}
            disabled={sending}
            className="
              px-4 py-3 font-mono text-xs
              border border-crt-800 text-crt-600
              hover:border-crt-600 hover:text-crt-400
              disabled:opacity-30
              transition-all duration-200
            "
            whileTap={{ scale: 0.98 }}
          >
            CANCEL
          </motion.button>
        )}
      </div>

      {rateRemaining <= 3 && rateRemaining > 0 && (
        <p className="font-mono text-[10px] text-amber-600 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" />
          {rateRemaining} D-Mail{rateRemaining !== 1 ? "s" : ""} remaining this hour.
          Timeline stability requires caution.
        </p>
      )}

      {!compact && (
        <p className="font-mono text-[10px] text-crt-800 text-center">
          ⚠ Every D-Mail shifts the world line divergence. SERN monitors all transmissions.
        </p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Field wrapper
// ---------------------------------------------------------------------------

function FormField({
  label,
  error,
  children,
}: {
  label:    string;
  error?:   string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block font-pixel text-[9px] text-neon-700 tracking-widest">
        {label}
      </label>
      {children}
      <AnimatePresence>
        {error && (
          <motion.p
            className="font-mono text-xs text-sern-400 flex items-center gap-1"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{    opacity: 0, height: 0 }}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

export default DMailComposer;
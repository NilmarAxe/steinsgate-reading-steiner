"use client";

// =============================================================================
// src/app/dmail/page.tsx
// D-Mail System — Temporal Messaging Interface
// Send messages to the past. Shift world lines. Beware of SERN.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useState, useCallback, useRef } from "react";
import { useSession }                               from "next-auth/react";
import { motion, AnimatePresence }                  from "framer-motion";
import { useForm }                                  from "react-hook-form";
import { zodResolver }                              from "@hookform/resolvers/zod";
import { z }                                        from "zod";
import {
  Mail,
  Send,
  Inbox,
  Clock,
  Lock,
  Unlock,
  Zap,
  RotateCcw,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { DIVERGENCE }                        from "@/constants";
import { getDivergenceColor }                        from "@/constants";
import type { DMail, DMailStatus, LabMemberSummary } from "@/types";
import { useSound }                                  from "use-sound";
import { SOUNDS }                                    from "@/constants";

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const sendDMailSchema = z.object({
  subject:         z.string().min(1, "Subject is required").max(120),
  content:         z.string().min(1, "Content is required").max(2000),
  recipientId:     z.string().optional(),
  targetTimestamp: z.string().optional(),
  isEncrypted:     z.boolean().default(false),
  selfDestructs:   z.boolean().default(false),
  destructAt:      z.string().optional().nullable(),
});

type SendDMailForm = z.infer<typeof sendDMailSchema>;

// ---------------------------------------------------------------------------
// Tab type
// ---------------------------------------------------------------------------

type DMailTab = "inbox" | "sent" | "compose";

// ---------------------------------------------------------------------------
// Status colors
// ---------------------------------------------------------------------------

const STATUS_COLORS: Record<DMailStatus, string> = {
  PENDING:  "#ffcc00",
  SENT:     "#00ff00",
  RECEIVED: "#3b82f6",
  FAILED:   "#c8102e",
  RECALLED: "#555555",
};

const STATUS_ICONS: Record<DMailStatus, React.ReactNode> = {
  PENDING:  <Clock      className="w-3 h-3" />,
  SENT:     <Send       className="w-3 h-3" />,
  RECEIVED: <Inbox      className="w-3 h-3" />,
  FAILED:   <AlertTriangle className="w-3 h-3" />,
  RECALLED: <RotateCcw  className="w-3 h-3" />,
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function DMailPage() {
  const { data: session }     = useSession();
  const [tab, setTab]         = useState<DMailTab>("inbox");
  const [inbox, setInbox]     = useState<DMail[]>([]);
  const [sent, setSent]       = useState<DMail[]>([]);
  const [members, setMembers] = useState<LabMemberSummary[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [divergencePreview] = useState(DIVERGENCE.DEFAULT_SHIFT);
  const [currentDivergence, setCurrentDivergence] = useState<number>(DIVERGENCE.INITIAL);
  const sendingRef = useRef(false);

  // Sound effects
  const [playSend]    = useSound(SOUNDS.DMAIL_SEND,    { volume: 0.6 });
  const [playReceive] = useSound(SOUNDS.DMAIL_RECEIVE,  { volume: 0.5 });

  // -------------------------------------------------------------------------
  // Form
  // -------------------------------------------------------------------------

  const form = useForm<SendDMailForm>({
    resolver: zodResolver(sendDMailSchema),
    defaultValues: {
      subject:       "",
      content:       "",
      recipientId:   "",
      isEncrypted:   false,
      selfDestructs: false,
    },
  });

  const watchEncrypted   = form.watch("isEncrypted");
  const watchSelfDestruct = form.watch("selfDestructs");

  // -------------------------------------------------------------------------
  // Fetch data
  // -------------------------------------------------------------------------

  const fetchData = useCallback(async () => {
    try {
      const [inboxRes, sentRes, membersRes, divRes] = await Promise.all([
        fetch("/api/dmail?type=received&pageSize=20"),
        fetch("/api/dmail?type=sent&pageSize=20"),
        fetch("/api/members?pageSize=50"),
        fetch("/api/divergence"),
      ]);

      const [inboxData, sentData, membersData, divData] = await Promise.all([
        inboxRes.ok    ? inboxRes.json()   : null,
        sentRes.ok     ? sentRes.json()    : null,
        membersRes.ok  ? membersRes.json() : null,
        divRes.ok      ? divRes.json()     : null,
      ]) as [
        { data: { data: DMail[] } } | null,
        { data: { data: DMail[] } } | null,
        { data: { data: LabMemberSummary[] } } | null,
        { data: { value: number } } | null,
      ];

      if (inboxData)   { setInbox(inboxData.data.data); playReceive(); }
      if (sentData)    setSent(sentData.data.data);
      if (membersData) setMembers(
        membersData.data.data.filter((m) => m.id !== session?.user.memberId)
      );
      if (divData)     setCurrentDivergence(divData.data.value);
    } catch (err) {
      console.error("[D-Mail] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [session, playReceive]);

  useEffect(() => { void fetchData(); }, [fetchData]);

  // -------------------------------------------------------------------------
  // Send D-Mail
  // -------------------------------------------------------------------------

  const onSend = async (data: SendDMailForm) => {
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
          targetTimestamp: data.targetTimestamp || undefined,
          destructAt:      data.destructAt     || undefined,
        }),
      });

      const body = await res.json() as { error?: string; data?: DMail };

      if (!res.ok) {
        setFeedback({ type: "error", message: body.error ?? "Transmission failed." });
        return;
      }

      playSend();
      setFeedback({
        type:    "success",
        message: `D-Mail transmitted. World line divergence shifted by +${DIVERGENCE.DEFAULT_SHIFT.toFixed(6)}%.`,
      });
      form.reset();
      if (body.data?.sender) {
        setSent((prev) => [body.data!, ...prev]);
      } else {
        void fetchData();
      }
      setTimeout(() => setTab("sent"), 1500);
    } catch {
      setFeedback({ type: "error", message: "Temporal anomaly — transmission aborted." });
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  };

  // -------------------------------------------------------------------------
  // Recall D-Mail
  // -------------------------------------------------------------------------

  const onRecall = async (dmailId: string) => {
    try {
      const res = await fetch(`/api/dmail/${dmailId}/recall`, { method: "POST" });
      if (res.ok) {
        setSent((prev) =>
          prev.map((d) => d.id === dmailId ? { ...d, status: "RECALLED" } : d)
        );
        setFeedback({ type: "success", message: "D-Mail recalled. World line restored." });
      }
    } catch {
      setFeedback({ type: "error", message: "Recall failed — timeline locked." });
    }
  };

  // -------------------------------------------------------------------------
  // Divergence preview
  // -------------------------------------------------------------------------

  const futureDiv = currentDivergence + divergencePreview;
  const futureColor = getDivergenceColor(futureDiv);
  const currentColor = getDivergenceColor(currentDivergence);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="max-w-5xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-xs text-crt-600 tracking-widest mb-1">
            TEMPORAL MESSAGING SYSTEM
          </p>
          <h1 className="font-pixel text-lg text-neon-500 text-glow-green">
            D-MAIL
          </h1>
        </div>
        <div
          className="px-4 py-2 border font-mono text-xs"
          style={{ borderColor: `${currentColor}44`, color: currentColor }}
        >
          DIV: {currentDivergence.toFixed(6)}%
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-neon-900/50">
        {(["inbox", "sent", "compose"] as DMailTab[]).map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setFeedback(null); }}
            className={`
              px-6 py-3 font-pixel text-[9px] tracking-widest transition-all duration-200
              flex items-center gap-2
              ${tab === t
                ? "text-neon-500 border-b-2 border-neon-500 -mb-px text-glow-green"
                : "text-crt-600 hover:text-crt-400"
              }
            `}
          >
            {t === "inbox"   && <Inbox className="w-3 h-3" />}
            {t === "sent"    && <Send  className="w-3 h-3" />}
            {t === "compose" && <Mail  className="w-3 h-3" />}
            {t.toUpperCase()}
            {t === "inbox" && inbox.length > 0 && (
              <span className="px-1.5 py-0.5 bg-neon-950/60 text-neon-500 text-[8px] border border-neon-800">
                {inbox.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Feedback */}
      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={feedback.message}
            className={`flex items-center gap-3 p-3 border font-mono text-sm
              ${feedback.type === "error"
                ? "border-sern-500/40 bg-sern-950/20 text-sern-400"
                : "border-neon-700/40 bg-neon-950/10 text-neon-400"}
            `}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y:   0 }}
            exit={{    opacity: 0, y: -6 }}
          >
            {feedback.type === "error"
              ? <AlertTriangle className="w-4 h-4 shrink-0" />
              : <CheckCircle   className="w-4 h-4 shrink-0" />
            }
            {feedback.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* Tab: INBOX                                                          */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence mode="wait">
        {tab === "inbox" && (
          <motion.div
            key="inbox"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x:  0 }}
            exit={{    opacity: 0, x:  8 }}
            transition={{ duration: 0.2 }}
            className="space-y-2"
          >
            {loading ? (
              <LoadingSkeleton count={4} />
            ) : inbox.length === 0 ? (
              <EmptyMailbox message="No D-Mails received in this timeline." />
            ) : (
              inbox.map((dmail) => (
                <DMailCard
                  key={dmail.id}
                  dmail={dmail}
                  expanded={expanded === dmail.id}
                  onExpand={() => setExpanded((v) => v === dmail.id ? null : dmail.id)}
                  showRecall={false}
                />
              ))
            )}
          </motion.div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Tab: SENT                                                         */}
        {/* ---------------------------------------------------------------- */}
        {tab === "sent" && (
          <motion.div
            key="sent"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x:  0 }}
            exit={{    opacity: 0, x:  8 }}
            transition={{ duration: 0.2 }}
            className="space-y-2"
          >
            {loading ? (
              <LoadingSkeleton count={4} />
            ) : sent.length === 0 ? (
              <EmptyMailbox
                message="No D-Mails sent. The timeline remains unchanged."
                action="Send your first D-Mail"
                onAction={() => setTab("compose")}
              />
            ) : (
              sent.map((dmail) => (
                <DMailCard
                  key={dmail.id}
                  dmail={dmail}
                  expanded={expanded === dmail.id}
                  onExpand={() => setExpanded((v) => v === dmail.id ? null : dmail.id)}
                  showRecall={dmail.status === "SENT"}
                  onRecall={() => onRecall(dmail.id)}
                />
              ))
            )}
          </motion.div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Tab: COMPOSE                                                      */}
        {/* ---------------------------------------------------------------- */}
        {tab === "compose" && (
          <motion.div
            key="compose"
            initial={{ opacity: 0, x: 8  }}
            animate={{ opacity: 1, x: 0  }}
            exit={{    opacity: 0, x: -8 }}
            transition={{ duration: 0.2 }}
          >
            <form onSubmit={form.handleSubmit(onSend)} className="space-y-5">

              {/* Divergence preview */}
              <div className="grid grid-cols-2 gap-4 p-4 border border-neon-900/30 bg-lab-900/50">
                <div>
                  <p className="font-mono text-[10px] text-crt-600 tracking-widest mb-1">
                    CURRENT DIVERGENCE
                  </p>
                  <p className="font-diverge text-xl tabular-nums"
                    style={{ color: currentColor }}>
                    {currentDivergence.toFixed(6)}%
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] text-crt-600 tracking-widest mb-1">
                    AFTER TRANSMISSION
                  </p>
                  <p className="font-diverge text-xl tabular-nums"
                    style={{ color: futureColor }}>
                    {futureDiv.toFixed(6)}%
                  </p>
                </div>
                <div className="col-span-2">
                  <div className="h-px w-full" style={{ background: `linear-gradient(90deg, ${currentColor}, ${futureColor})` }} />
                  <p className="font-mono text-[10px] text-crt-600 mt-1">
                    Estimated divergence shift: +{divergencePreview.toFixed(6)}%
                  </p>
                </div>
              </div>

              {/* Subject */}
              <FormField
                label="SUBJECT"
                error={form.formState.errors.subject?.message}
              >
                <input
                  {...form.register("subject")}
                  className="input-lab w-full"
                  placeholder="Message to my past self..."
                  maxLength={120}
                  disabled={sending}
                />
              </FormField>

              {/* Recipient */}
              <FormField
                label="RECIPIENT (optional — leave blank to send to self)"
                error={form.formState.errors.recipientId?.message}
              >
                <select
                  {...form.register("recipientId")}
                  className="input-lab w-full"
                  disabled={sending}
                >
                  <option value="">— Broadcast to the past —</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      #{String(m.memberNumber).padStart(3, "0")} {m.nickname}
                    </option>
                  ))}
                </select>
              </FormField>

              {/* Target timestamp */}
              <FormField
                label="TARGET TIME (optional — temporal destination)"
                error={form.formState.errors.targetTimestamp?.message}
              >
                <input
                  {...form.register("targetTimestamp")}
                  type="datetime-local"
                  className="input-lab w-full"
                  disabled={sending}
                />
              </FormField>

              {/* Content */}
              <FormField
                label={`CONTENT (${form.watch("content")?.length ?? 0}/2000)`}
                error={form.formState.errors.content?.message}
              >
                <textarea
                  {...form.register("content")}
                  rows={6}
                  className="input-lab w-full resize-none"
                  placeholder="The gel-banana is in the microwave..."
                  maxLength={2000}
                  disabled={sending}
                />
              </FormField>

              {/* Options row */}
              <div className="flex flex-wrap gap-4">
                {/* Encrypt toggle */}
                <ToggleField
                  id="isEncrypted"
                  label="ENCRYPT"
                  description="SERN-proof encryption"
                  icon={watchEncrypted ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  checked={watchEncrypted}
                  onChange={(v) => form.setValue("isEncrypted", v)}
                  color="neon"
                />

                {/* Self-destruct toggle */}
                <ToggleField
                  id="selfDestructs"
                  label="SELF-DESTRUCT"
                  description="Auto-delete after delivery"
                  icon={<Zap className="w-3.5 h-3.5" />}
                  checked={watchSelfDestruct}
                  onChange={(v) => form.setValue("selfDestructs", v)}
                  color="sern"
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
                    <FormField label="DESTRUCT AT">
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

              {/* Submit */}
              <motion.button
                type="submit"
                disabled={sending}
                className="
                  w-full py-4 font-pixel text-[10px] tracking-widest
                  border border-neon-500 text-neon-500
                  hover:bg-neon-500 hover:text-lab-900
                  disabled:opacity-40 disabled:cursor-not-allowed
                  transition-all duration-200
                  flex items-center justify-center gap-3
                "
                style={{ boxShadow: sending ? "none" : "0 0 16px rgba(0,255,0,0.2)" }}
                whileTap={sending ? {} : { scale: 0.99 }}
              >
                {sending
                  ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> TRANSMITTING TO THE PAST...</>
                  : <><Send    className="w-3.5 h-3.5" /> SEND D-MAIL</>
                }
              </motion.button>

              <p className="font-mono text-[10px] text-crt-700 text-center">
                ⚠ Every D-Mail shifts the world line divergence. SERN may be watching.
              </p>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function DMailCard({
  dmail,
  expanded,
  onExpand,
  showRecall,
  onRecall,
}: {
  dmail:      DMail;
  expanded:   boolean;
  onExpand:   () => void;
  showRecall: boolean;
  onRecall?:  () => void;
}) {
  const color = STATUS_COLORS[dmail.status];

  return (
    <motion.div
      layout
      className="border border-neon-900/30 hover:border-neon-800/50 transition-colors"
    >
      {/* Header row */}
      <button
        onClick={onExpand}
        className="w-full flex items-start gap-3 p-4 text-left group"
      >
        <span style={{ color }} className="mt-0.5 shrink-0">
          {STATUS_ICONS[dmail.status]}
        </span>

        <div className="flex-1 min-w-0">
          <p className="font-mono text-sm text-neon-400 group-hover:text-neon-300 transition-colors truncate">
            {dmail.subject}
          </p>
          <p className="font-mono text-[10px] text-crt-600 mt-0.5">
            {dmail.sender?.nickname ?? "Unknown"}
            {dmail.recipient?.nickname && ` → ${dmail.recipient.nickname}`}
            {" · "}
            {dmail.sentAt
              ? new Date(dmail.sentAt).toLocaleString("en-US", { hour12: false })
              : "Pending"}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {dmail.isEncrypted && (
            <span title="Encrypted" className="flex">
              <Lock className="w-3 h-3 text-neon-700" />
            </span>
          )}
          {dmail.selfDestructs && (
            <span title="Self-destructs" className="flex">
              <Zap className="w-3 h-3 text-amber-500" />
            </span>
          )}
          <span
            className="font-mono text-[9px] tracking-widest"
            style={{ color }}
          >
            {dmail.status}
          </span>
          {expanded
            ? <ChevronUp   className="w-3.5 h-3.5 text-crt-600" />
            : <ChevronDown className="w-3.5 h-3.5 text-crt-600" />
          }
        </div>
      </button>

      {/* Expanded content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{    opacity: 0, height: 0 }}
            className="border-t border-neon-900/20"
          >
            <div className="p-4 space-y-4">
              {/* Content */}
              <pre className="font-mono text-sm text-neon-400 whitespace-pre-wrap leading-relaxed">
                {dmail.content}
              </pre>

              {/* Meta */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-neon-900/20">
                <MetaItem label="DIVERGENCE SHIFT"
                  value={`+${(dmail.divergenceShift ?? 0).toFixed(6)}%`}
                  color="#00ff00"
                />
                {dmail.targetTimestamp && (
                  <MetaItem
                    label="TARGET TIME"
                    value={new Date(dmail.targetTimestamp).toLocaleString("en-US")}
                  />
                )}
                {dmail.deliveredAt && (
                  <MetaItem
                    label="DELIVERED AT"
                    value={new Date(dmail.deliveredAt).toLocaleString("en-US")}
                  />
                )}
              </div>

              {/* Actions */}
              {showRecall && onRecall && (
                <div className="flex justify-end">
                  <button
                    onClick={onRecall}
                    className="flex items-center gap-2 px-4 py-2 font-mono text-xs text-sern-400
                      border border-sern-900/50 hover:border-sern-500/50 hover:bg-sern-950/20
                      transition-all duration-200"
                  >
                    <RotateCcw className="w-3 h-3" />
                    RECALL D-MAIL
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function MetaItem({
  label,
  value,
  color = "#555555",
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div>
      <p className="font-mono text-[9px] text-crt-700 tracking-widest">{label}</p>
      <p className="font-mono text-xs mt-0.5" style={{ color }}>{value}</p>
    </div>
  );
}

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
            <AlertTriangle className="w-3 h-3" /> {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToggleField({
  label,
  description,
  icon,
  checked,
  onChange,
  color,
}: {
  id:          string;
  label:       string;
  description: string;
  icon:        React.ReactNode;
  checked:     boolean;
  onChange:    (v: boolean) => void;
  color:       "neon" | "sern";
}) {
  const c = color === "neon"
    ? { border: "#00ff0044", text: "#00ff00", bg: "#00ff0011" }
    : { border: "#c8102e44", text: "#c8102e", bg: "#c8102e11" };

  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center gap-3 px-4 py-3 border transition-all duration-200 text-left"
      style={checked
        ? { borderColor: c.border, background: c.bg, color: c.text }
        : { borderColor: "#1a1a1a", color: "#555555" }
      }
    >
      {icon}
      <div>
        <p className="font-pixel text-[9px] tracking-widest">{label}</p>
        <p className="font-mono text-[10px] text-crt-600 mt-0.5">{description}</p>
      </div>
      <div
        className="ml-auto w-8 h-4 border flex items-center transition-all duration-200"
        style={{ borderColor: checked ? c.text : "#333" }}
      >
        <div
          className="w-3 h-3 transition-all duration-200"
          style={{
            background:  checked ? c.text : "#333",
            transform:   checked ? "translateX(18px)" : "translateX(1px)",
            boxShadow:   checked ? `0 0 6px ${c.text}` : "none",
          }}
        />
      </div>
    </button>
  );
}

function EmptyMailbox({
  message,
  action,
  onAction,
}: {
  message:   string;
  action?:   string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
      <Mail className="w-10 h-10 text-neon-900" />
      <p className="font-mono text-sm text-crt-600">{message}</p>
      {action && onAction && (
        <button
          onClick={onAction}
          className="font-pixel text-[9px] text-neon-600 hover:text-neon-400
            border border-neon-900/50 hover:border-neon-700/50
            px-4 py-2 transition-all duration-200 tracking-widest"
        >
          {action.toUpperCase()}
        </button>
      )}
    </div>
  );
}

function LoadingSkeleton({ count }: { count: number }) {
  return (
    <div className="space-y-2 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-16 bg-neon-950/20 border border-neon-900/20" />
      ))}
    </div>
  );
}
"use client";

// =============================================================================
// src/app/lab/page.tsx
// Lab Dashboard — Future Gadget Lab HQ
// Stats, recent D-Mails, online members, world line status and quick actions.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useState, useCallback } from "react";
import { useRouter }                         from "next/navigation";
import { useSession }                        from "next-auth/react";
import { motion }                            from "framer-motion";
import {
  Mail,
  GitBranch,
  MessageSquare,
  Zap,
  Terminal,
  Users,
  Activity,
  Clock,
  ArrowRight,
  Send,
  RotateCcw,
} from "lucide-react";

import { ROUTES, DIVERGENCE, APP }               from "@/constants";
import { getDivergenceColor, getDivergenceLabel } from "@/constants";
import type { DMailSummary, LabMemberSummary, WorldLine } from "@/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DashboardStats {
  dMailsSent:        number;
  dMailsReceived:    number;
  worldLinesVisited: number;
  divergenceXp:      number;
  onlineMembers:     number;
  totalDMails:       number;
}

// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const containerVariants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.07 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LabDashboard() {
  const router         = useRouter();
  const { data: session } = useSession();

  const [stats, setStats]             = useState<DashboardStats | null>(null);
  const [recentDMails, setRecentDMails] = useState<DMailSummary[]>([]);
  const [onlineMembers, setOnlineMembers] = useState<LabMemberSummary[]>([]);
  const [activeWorldLine, setActiveWorldLine] = useState<WorldLine | null>(null);
  const [divergence, setDivergence]   = useState<number>(DIVERGENCE.INITIAL);
  const [loading, setLoading]         = useState(true);
  const [time, setTime]               = useState(new Date());

  // -------------------------------------------------------------------------
  // Live clock
  // -------------------------------------------------------------------------
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // -------------------------------------------------------------------------
  // Fetch dashboard data
  // -------------------------------------------------------------------------
  const fetchDashboard = useCallback(async () => {
    try {
      const [statsRes, dmailRes, membersRes, wlRes, divRes] = await Promise.all([
        fetch("/api/members/me/stats"),
        fetch("/api/dmail?pageSize=5&sort=desc"),
        fetch("/api/members?online=true&pageSize=10"),
        fetch("/api/worldlines?state=ACTIVE&pageSize=1"),
        fetch("/api/divergence"),
      ]);

      const [statsData, dmailData, membersData, wlData, divData] =
        await Promise.all([
          statsRes.ok    ? statsRes.json()   : null,
          dmailRes.ok    ? dmailRes.json()   : null,
          membersRes.ok  ? membersRes.json() : null,
          wlRes.ok       ? wlRes.json()      : null,
          divRes.ok      ? divRes.json()     : null,
        ]) as [
          { data: DashboardStats } | null,
          { data: { data: DMailSummary[] } } | null,
          { data: { data: LabMemberSummary[] } } | null,
          { data: { data: WorldLine[] } } | null,
          { data: { value: number } } | null,
        ];

      if (statsData)   setStats(statsData.data);
      if (dmailData)   setRecentDMails(dmailData.data.data);
      if (membersData) setOnlineMembers(membersData.data.data);
      if (wlData)      setActiveWorldLine(wlData.data.data[0] ?? null);
      if (divData)     setDivergence(divData.data.value);
    } catch (err) {
      console.error("[Dashboard] Failed to fetch data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchDashboard(); }, [fetchDashboard]);

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------
  const divergenceColor = getDivergenceColor(divergence);
  const divergenceLabel = getDivergenceLabel(divergence);
  const member          = session?.user;

  // -------------------------------------------------------------------------
  // Render — loading skeleton
  // -------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-neon-950/40 rounded" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 bg-neon-950/20 border border-neon-900/30 rounded" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 h-72 bg-neon-950/20 border border-neon-900/30 rounded" />
          <div className="h-72 bg-neon-950/20 border border-neon-900/30 rounded" />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <motion.div
      className="space-y-6 max-w-7xl mx-auto"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >

      {/* ------------------------------------------------------------------ */}
      {/* Header                                                              */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
      >
        <div>
          <p className="font-mono text-xs text-crt-600 tracking-widest mb-1">
            WELCOME BACK, LAB MEMBER
          </p>
          <h1 className="font-pixel text-xl text-neon-500 text-glow-green leading-tight">
            {member?.nickname ?? "Unknown Member"}
          </h1>
          <p className="font-mono text-sm text-crt-500 mt-1">
            {member?.title} — #{String(member?.memberNumber ?? 0).padStart(3, "0")}
          </p>
        </div>

        {/* Live clock */}
        <div className="text-right">
          <p className="font-diverge text-2xl text-neon-500 tracking-widest tabular-nums">
            {time.toLocaleTimeString("en-US", { hour12: false })}
          </p>
          <p className="font-mono text-xs text-crt-600">
            {time.toLocaleDateString("en-US", {
              weekday: "short",
              year:    "numeric",
              month:   "short",
              day:     "numeric",
            })}
          </p>
        </div>
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Divergence Banner                                                   */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        variants={itemVariants}
        className="flex items-center justify-between px-5 py-4 border"
        style={{
          borderColor: `${divergenceColor}44`,
          background:  `${divergenceColor}07`,
          boxShadow:   `0 0 20px ${divergenceColor}22`,
        }}
      >
        <div>
          <p className="font-mono text-[10px] text-crt-600 tracking-[0.3em] mb-1">
            CURRENT WORLD LINE DIVERGENCE
          </p>
          <p
            className="font-diverge text-3xl tabular-nums tracking-widest"
            style={{ color: divergenceColor, textShadow: `0 0 15px ${divergenceColor}88` }}
          >
            {divergence.toFixed(DIVERGENCE.PRECISION)}
            <span className="text-lg ml-1">%</span>
          </p>
        </div>

        <div className="text-right">
          <p
            className="font-pixel text-[10px] tracking-widest"
            style={{ color: divergenceColor }}
          >
            {divergenceLabel.replace(/_/g, " ")}
          </p>
          {activeWorldLine && (
            <p className="font-mono text-xs text-crt-600 mt-1">
              {activeWorldLine.name}
            </p>
          )}
        </div>
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Stats Grid                                                          */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {[
          {
            label: "D-Mails Sent",
            value: stats?.dMailsSent ?? 0,
            icon:  <Send className="w-4 h-4" />,
            color: "neon",
            href:  ROUTES.DMAIL,
          },
          {
            label: "D-Mails Received",
            value: stats?.dMailsReceived ?? 0,
            icon:  <Mail className="w-4 h-4" />,
            color: "neon",
            href:  ROUTES.DMAIL,
          },
          {
            label: "World Lines",
            value: stats?.worldLinesVisited ?? 0,
            icon:  <GitBranch className="w-4 h-4" />,
            color: "diverge",
            href:  ROUTES.WORLDLINES,
          },
          {
            label: "Divergence XP",
            value: stats?.divergenceXp?.toFixed(2) ?? "0.00",
            icon:  <Activity className="w-4 h-4" />,
            color: "amber",
            href:  ROUTES.PROFILE,
          },
        ].map((stat) => (
          <StatCard
            key={stat.label}
            label={stat.label}
            value={stat.value}
            icon={stat.icon}
            color={stat.color as "neon" | "diverge" | "amber"}
            onClick={() => router.push(stat.href)}
          />
        ))}
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Main grid — Recent D-Mails + Online Members                        */}
      {/* ------------------------------------------------------------------ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Recent D-Mails */}
        <motion.div variants={itemVariants} className="lg:col-span-2 lab-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-neon-500" />
              <h2 className="font-pixel text-[10px] text-neon-500 tracking-widest">
                RECENT D-MAILS
              </h2>
            </div>
            <button
              onClick={() => router.push(ROUTES.DMAIL)}
              className="font-mono text-xs text-crt-600 hover:text-neon-500 transition-colors flex items-center gap-1"
            >
              VIEW ALL <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {recentDMails.length === 0 ? (
            <EmptyState
              message="No D-Mails in this timeline."
              action="Send your first D-Mail"
              onAction={() => router.push(ROUTES.DMAIL)}
            />
          ) : (
            <div className="space-y-2">
              {recentDMails.map((dmail) => (
                <DMailRow key={dmail.id} dmail={dmail} />
              ))}
            </div>
          )}
        </motion.div>

        {/* Online Members */}
        <motion.div variants={itemVariants} className="lab-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-neon-500" />
              <h2 className="font-pixel text-[10px] text-neon-500 tracking-widest">
                ONLINE NOW
              </h2>
            </div>
            <span className="font-mono text-xs text-crt-600">
              {onlineMembers.length} member{onlineMembers.length !== 1 ? "s" : ""}
            </span>
          </div>

          {onlineMembers.length === 0 ? (
            <EmptyState message="No members online in this world line." />
          ) : (
            <div className="space-y-2">
              {onlineMembers.map((m) => (
                <MemberRow key={m.id} member={m} />
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Quick Actions                                                       */}
      {/* ------------------------------------------------------------------ */}
      <motion.div variants={itemVariants}>
        <p className="font-pixel text-[10px] text-crt-600 tracking-widest mb-3">
          QUICK ACTIONS
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: "Send D-Mail",   icon: <Send        className="w-4 h-4" />, href: ROUTES.DMAIL,       color: "neon"   },
            { label: "Lab Chat",      icon: <MessageSquare className="w-4 h-4" />, href: ROUTES.CHAT,      color: "neon"   },
            { label: "Microwave",     icon: <Zap         className="w-4 h-4" />, href: ROUTES.MICROWAVE,   color: "amber"  },
            { label: "World Lines",   icon: <GitBranch   className="w-4 h-4" />, href: ROUTES.WORLDLINES,  color: "diverge"},
            { label: "SERN Terminal", icon: <Terminal    className="w-4 h-4" />, href: ROUTES.TERMINAL,    color: "sern"   },
          ].map((action) => (
            <QuickAction
              key={action.label}
              label={action.label}
              icon={action.icon}
              color={action.color as "neon" | "amber" | "diverge" | "sern"}
              onClick={() => router.push(action.href)}
            />
          ))}
        </div>
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Lab Status Footer                                                   */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        variants={itemVariants}
        className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-t border-neon-900/30"
      >
        {[
          { label: "D-MAIL CHANNEL", value: "OPEN",       color: "#00ff00" },
          { label: "SERN STATUS",    value: "MONITORING", color: "#c8102e" },
          { label: "IBN 5100",       value: "CONNECTED",  color: "#00ff00" },
          { label: "LAB VERSION",    value: APP.VERSION,  color: "#555555" },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: s.color, boxShadow: `0 0 4px ${s.color}` }}
            />
            <span className="font-mono text-[10px] text-crt-600 tracking-widest">
              {s.label}:{" "}
              <span style={{ color: s.color }}>{s.value}</span>
            </span>
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatCard({
  label,
  value,
  icon,
  color,
  onClick,
}: {
  label:   string;
  value:   string | number;
  icon:    React.ReactNode;
  color:   "neon" | "diverge" | "amber";
  onClick: () => void;
}) {
  const colors = {
    neon:   { border: "#00ff0033", text: "#00ff00", glow: "#00ff0022" },
    diverge:{ border: "#3b82f633", text: "#3b82f6", glow: "#3b82f622" },
    amber:  { border: "#ffcc0033", text: "#ffcc00", glow: "#ffcc0022" },
  };
  const c = colors[color];

  return (
    <button
      onClick={onClick}
      className="lab-card p-4 text-left hover:scale-[1.02] transition-transform duration-200 w-full"
      style={{ borderColor: c.border }}
    >
      <div className="flex items-center justify-between mb-3">
        <span style={{ color: c.text }}>{icon}</span>
        <ArrowRight className="w-3 h-3 text-crt-700" />
      </div>
      <p className="font-diverge text-2xl tabular-nums" style={{ color: c.text }}>
        {value}
      </p>
      <p className="font-mono text-[10px] text-crt-600 tracking-widest mt-1">
        {label.toUpperCase()}
      </p>
    </button>
  );
}

function DMailRow({ dmail }: { dmail: DMailSummary }) {
  const statusColors: Record<string, string> = {
    PENDING:  "#ffcc00",
    SENT:     "#00ff00",
    RECEIVED: "#3b82f6",
    FAILED:   "#c8102e",
    RECALLED: "#555555",
  };
  const color = statusColors[dmail.status] ?? "#555555";

  return (
    <div className="flex items-start gap-3 p-3 border border-neon-900/30 hover:border-neon-800/50 transition-colors group">
      <RotateCcw
        className="w-3.5 h-3.5 mt-0.5 shrink-0"
        style={{ color }}
      />
      <div className="flex-1 min-w-0">
        <p className="font-mono text-sm text-neon-400 truncate group-hover:text-neon-300 transition-colors">
          {dmail.subject}
        </p>
        <p className="font-mono text-[10px] text-crt-600 mt-0.5">
          FROM {dmail.sender.nickname.toUpperCase()}
          {dmail.recipient && ` → ${dmail.recipient.nickname.toUpperCase()}`}
        </p>
      </div>
      <div className="text-right shrink-0">
        <span
          className="font-mono text-[9px] tracking-widest"
          style={{ color }}
        >
          {dmail.status}
        </span>
        <p className="font-mono text-[9px] text-crt-700 mt-0.5">
          {dmail.sentAt
            ? new Date(dmail.sentAt).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" })
            : "--:--"
          }
        </p>
      </div>
    </div>
  );
}

function MemberRow({ member }: { member: LabMemberSummary }) {
  return (
    <div className="flex items-center gap-3 p-2 hover:bg-neon-950/20 transition-colors">
      {/* Avatar placeholder */}
      <div className="w-7 h-7 border border-neon-800/50 flex items-center justify-center shrink-0 bg-lab-700">
        <span className="font-pixel text-[8px] text-neon-600">
          {String(member.memberNumber).padStart(2, "0")}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-mono text-xs text-neon-500 truncate">{member.nickname}</p>
        <p className="font-mono text-[9px] text-crt-600 truncate">{member.title}</p>
      </div>
      <span className="w-1.5 h-1.5 rounded-full bg-neon-500 shrink-0"
        style={{ boxShadow: "0 0 4px #00ff00" }}
      />
    </div>
  );
}

function QuickAction({
  label,
  icon,
  color,
  onClick,
}: {
  label:   string;
  icon:    React.ReactNode;
  color:   "neon" | "amber" | "diverge" | "sern";
  onClick: () => void;
}) {
  const colors = {
    neon:    { border: "#00ff0033", text: "#00ff00", hover: "#00ff0011" },
    amber:   { border: "#ffcc0033", text: "#ffcc00", hover: "#ffcc0011" },
    diverge: { border: "#3b82f633", text: "#3b82f6", hover: "#3b82f611" },
    sern:    { border: "#c8102e33", text: "#c8102e", hover: "#c8102e11" },
  };
  const c = colors[color];

  return (
    <motion.button
      onClick={onClick}
      className="flex flex-col items-center gap-2 p-4 border font-mono text-xs text-center transition-all duration-200"
      style={{ borderColor: c.border, color: c.text }}
      whileHover={{
        borderColor: c.text,
        background:  c.hover,
        boxShadow:   `0 0 12px ${c.text}33`,
      }}
      whileTap={{ scale: 0.97 }}
    >
      {icon}
      <span className="text-[10px] tracking-wide leading-tight">{label}</span>
    </motion.button>
  );
}

function EmptyState({
  message,
  action,
  onAction,
}: {
  message:   string;
  action?:   string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
      <Clock className="w-6 h-6 text-crt-700" />
      <p className="font-mono text-sm text-crt-600">{message}</p>
      {action && onAction && (
        <button
          onClick={onAction}
          className="font-mono text-xs text-neon-600 hover:text-neon-400 transition-colors flex items-center gap-1"
        >
          {action} <ArrowRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
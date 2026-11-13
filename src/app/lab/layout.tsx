"use client";

// =============================================================================
// src/app/lab/layout.tsx
// Lab Layout — Future Gadget Lab Dashboard Shell
// Sidebar, header, divergence meter and auth guard for all /lab/* routes.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname }  from "next/navigation";
import { useSession, signOut }     from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail,
  GitBranch,
  MessageSquare,
  Zap,
  Terminal,
  GitCommit,
  User,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  Bell,
} from "lucide-react";

import { ROUTES, DIVERGENCE }        from "@/constants";
import { getDivergenceColor, getDivergenceLabel } from "@/constants";
import { connectSocket, disconnectSocket } from "@/lib/socket";
import type { DivergenceUpdatePayload, LabMemberPresence } from "@/lib/socket";

// ---------------------------------------------------------------------------
// Nav items
// ---------------------------------------------------------------------------

interface NavItem {
  label:    string;
  href:     string;
  icon:     React.ReactNode;
  badge?:   string;
  danger?:  boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Lab Dashboard", href: ROUTES.LAB,        icon: <LayoutDashboard className="w-4 h-4" /> },
  { label: "D-Mail",        href: ROUTES.DMAIL,       icon: <Mail            className="w-4 h-4" />, badge: "NEW" },
  { label: "World Lines",   href: ROUTES.WORLDLINES,  icon: <GitBranch       className="w-4 h-4" /> },
  { label: "Lab Chat",      href: ROUTES.CHAT,        icon: <MessageSquare   className="w-4 h-4" /> },
  { label: "Microwave",     href: ROUTES.MICROWAVE,   icon: <Zap             className="w-4 h-4" /> },
  { label: "Timeline",      href: ROUTES.TIMELINE,    icon: <GitCommit       className="w-4 h-4" /> },
  { label: "SERN Terminal", href: ROUTES.TERMINAL,    icon: <Terminal        className="w-4 h-4" />, danger: true },
  { label: "Profile",       href: ROUTES.PROFILE,     icon: <User            className="w-4 h-4" /> },
];

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export default function LabLayout({ children }: { children: React.ReactNode }) {
  const router               = useRouter();
  const pathname             = usePathname();
  const { data: session, status } = useSession();

  // Only the member id is used as an effect dependency. The session object
  // changes identity on every refetch (e.g. when the tab regains focus), which
  // would otherwise tear down and recreate the socket connection.
  const memberId = session?.user.memberId;

  const [sidebarOpen, setSidebarOpen]   = useState(false);
  const [divergence, setDivergence]     = useState<number>(DIVERGENCE.INITIAL);
  const [isConnected, setIsConnected]   = useState(false);
  const [onlineMemberIds, setOnlineMemberIds] = useState<string[]>([]);
  const [unreadCount] = useState(0);
  const [isShifting, setIsShifting]     = useState(false);
  const [shiftDelta, setShiftDelta]     = useState<number | null>(null);
  const shiftTimerRef                   = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Count distinct members, not join events
  const onlineCount = onlineMemberIds.length;

  // -------------------------------------------------------------------------
  // Auth guard
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(ROUTES.AUTH);
    }
  }, [status, router]);

  // -------------------------------------------------------------------------
  // Current divergence — loaded on entry and after every navigation, so the
  // header and sidebar never show only the initial value
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (status !== "authenticated") return;

    void (async () => {
      try {
        const res = await fetch("/api/divergence");
        if (!res.ok) return;

        const body = await res.json() as { data?: { value?: number } };
        if (typeof body.data?.value === "number") {
          setDivergence(body.data.value);
        }
      } catch {
        // Keep the value we already have
      }
    })();
  }, [status, pathname]);

  // -------------------------------------------------------------------------
  // Socket.io — connect on mount, disconnect on unmount
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (status !== "authenticated" || !memberId) return;

    const socket = connectSocket(memberId);

    const handleConnect = () => {
      setIsConnected(true);
      socket.emit("presence:ping");
    };

    const handleDisconnect = () => {
      setIsConnected(false);
      setOnlineMemberIds([]);
    };

    // Divergence updates
    const handleDivergence = (payload: DivergenceUpdatePayload) => {
      setIsShifting(true);
      setShiftDelta(payload.delta);
      setDivergence(payload.current);

      if (shiftTimerRef.current) clearTimeout(shiftTimerRef.current);
      shiftTimerRef.current = setTimeout(() => {
        setIsShifting(false);
        setShiftDelta(null);
      }, 2000);
    };

    // Presence
    const handlePresenceList = (members: LabMemberPresence[]) => {
      setOnlineMemberIds(members.filter((m) => m.isOnline).map((m) => m.memberId));
    };
    const handlePresenceJoin = (member: LabMemberPresence) => {
      setOnlineMemberIds((prev) =>
        prev.includes(member.memberId) ? prev : [...prev, member.memberId]
      );
    };
    const handlePresenceLeave = (leftMemberId: string) => {
      setOnlineMemberIds((prev) => prev.filter((id) => id !== leftMemberId));
    };

    socket.on("connect",           handleConnect);
    socket.on("disconnect",        handleDisconnect);
    socket.on("divergence:update", handleDivergence);
    socket.on("presence:list",     handlePresenceList);
    socket.on("presence:join",     handlePresenceJoin);
    socket.on("presence:leave",    handlePresenceLeave);

    // The connection may already be open (another page can open it first)
    if (socket.connected) handleConnect();

    return () => {
      socket.off("connect",           handleConnect);
      socket.off("disconnect",        handleDisconnect);
      socket.off("divergence:update", handleDivergence);
      socket.off("presence:list",     handlePresenceList);
      socket.off("presence:join",     handlePresenceJoin);
      socket.off("presence:leave",    handlePresenceLeave);

      if (shiftTimerRef.current) clearTimeout(shiftTimerRef.current);
      disconnectSocket();
    };
  }, [status, memberId]);

  // -------------------------------------------------------------------------
  // Loading / unauthenticated guard
  // -------------------------------------------------------------------------
  if (status === "loading") {
    return (
      <div className="min-h-screen bg-lab-800 flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="font-pixel text-xs text-neon-500 animate-pulse tracking-widest">
            LOADING LAB...
          </p>
          <div className="w-48 h-px bg-gradient-to-r from-transparent via-neon-500 to-transparent animate-pulse" />
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") return null;

  const member          = session!.user;
  const divergenceColor = getDivergenceColor(divergence);
  const divergenceLabel = getDivergenceLabel(divergence);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-lab-800 flex">

      {/* ------------------------------------------------------------------ */}
      {/* Sidebar — desktop                                                   */}
      {/* ------------------------------------------------------------------ */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-neon-900/50 bg-lab-900">
        <SidebarContent
          pathname={pathname}
          member={member}
          divergence={divergence}
          divergenceColor={divergenceColor}
          divergenceLabel={divergenceLabel}
          isShifting={isShifting}
          shiftDelta={shiftDelta}
          isConnected={isConnected}
          onlineCount={onlineCount}
          onSignOut={() => signOut({ callbackUrl: ROUTES.HOME })}
        />
      </aside>

      {/* ------------------------------------------------------------------ */}
      {/* Sidebar — mobile drawer                                             */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              className="fixed inset-0 z-40 bg-black/70 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{    opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
            />

            {/* Drawer */}
            <motion.aside
              className="fixed left-0 top-0 bottom-0 z-50 w-64 bg-lab-900 border-r border-neon-900/50 lg:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{    x: "-100%" }}
              transition={{ type: "tween", duration: 0.25 }}
            >
              <SidebarContent
                pathname={pathname}
                member={member}
                divergence={divergence}
                divergenceColor={divergenceColor}
                divergenceLabel={divergenceLabel}
                isShifting={isShifting}
                shiftDelta={shiftDelta}
                isConnected={isConnected}
                onlineCount={onlineCount}
                onSignOut={() => signOut({ callbackUrl: ROUTES.HOME })}
                onClose={() => setSidebarOpen(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* Main content area                                                   */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Header */}
        <header className="h-16 border-b border-neon-900/50 bg-lab-900/80 backdrop-blur-sm flex items-center justify-between px-4 lg:px-6 shrink-0">

          {/* Mobile menu toggle */}
          <button
            className="lg:hidden text-crt-500 hover:text-neon-500 transition-colors"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Page title — derived from pathname */}
          <div className="hidden lg:block">
            <p className="font-pixel text-[10px] text-neon-700 tracking-widest">
              {NAV_ITEMS.find((n) => n.href === pathname)?.label ?? "Future Gadget Lab"}
            </p>
          </div>

          {/* Right side — divergence + status indicators */}
          <div className="flex items-center gap-4 ml-auto">

            {/* Divergence mini-meter */}
            <div
              className="hidden sm:flex items-center gap-2 px-3 py-1 border font-mono text-xs"
              style={{
                borderColor: `${divergenceColor}66`,
                color:       divergenceColor,
                boxShadow:   isShifting ? `0 0 12px ${divergenceColor}44` : "none",
                transition:  "all 0.3s",
              }}
            >
              <span className="text-crt-600 text-[10px] tracking-widest">DIV</span>
              <span className="tabular-nums tracking-wider">
                {divergence.toFixed(6)}
                <span className="text-[10px] ml-0.5">%</span>
              </span>
              {isShifting && shiftDelta !== null && (
                <motion.span
                  className="text-[10px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{    opacity: 0 }}
                  style={{ color: shiftDelta > 0 ? "#00ff00" : "#c8102e" }}
                >
                  {shiftDelta > 0 ? "▲" : "▼"}
                </motion.span>
              )}
            </div>

            {/* Connection status */}
            <div
              className="flex items-center gap-1.5 font-mono text-xs"
              title={isConnected ? "Connected to Lab" : "Disconnected"}
            >
              {isConnected
                ? <Wifi    className="w-3.5 h-3.5 text-neon-500" />
                : <WifiOff className="w-3.5 h-3.5 text-sern-500" />
              }
              <span className={isConnected ? "text-neon-600" : "text-sern-600"}>
                {isConnected ? `${onlineCount} online` : "offline"}
              </span>
            </div>

            {/* Notifications */}
            <button
              className="relative text-crt-500 hover:text-neon-500 transition-colors"
              onClick={() => router.push(ROUTES.PROFILE)}
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-sern-500 text-white text-[8px] font-pixel rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {/* Member badge */}
            <div className="flex items-center gap-2">
              <span className="member-badge">
                #{String(member.memberNumber).padStart(3, "0")}
              </span>
              <span className="hidden md:block font-mono text-xs text-neon-600 max-w-[120px] truncate">
                {member.nickname}
              </span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <motion.main
          key={pathname}
          className="flex-1 overflow-auto p-4 lg:p-6"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          {children}
        </motion.main>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* World line shift — full-screen flash                               */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {isShifting && (
          <motion.div
            className="fixed inset-0 z-[9999] pointer-events-none"
            style={{ background: `${divergenceColor}08` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{    opacity: 0 }}
            transition={{ duration: 0.4 }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SidebarContent — shared between desktop and mobile drawer
// ---------------------------------------------------------------------------

interface SidebarProps {
  pathname:        string;
  member:          { nickname: string; memberNumber: number; title: string; role: string };
  divergence:      number;
  divergenceColor: string;
  divergenceLabel: string;
  isShifting:      boolean;
  shiftDelta:      number | null;
  isConnected:     boolean;
  onlineCount:     number;
  onSignOut:       () => void;
  onClose?:        () => void;
}

function SidebarContent({
  pathname,
  member,
  divergence,
  divergenceColor,
  divergenceLabel,
  isShifting,
  isConnected,
  onlineCount,
  onSignOut,
  onClose,
}: SidebarProps) {
  const router = useRouter();

  const navigate = (href: string) => {
    router.push(href);
    onClose?.();
  };

  return (
    <div className="flex flex-col h-full">

      {/* Logo area */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-neon-900/50 shrink-0">
        <button onClick={() => navigate(ROUTES.LAB)} className="text-left">
          <p className="font-pixel text-[10px] text-neon-500 text-glow-green tracking-wider leading-tight">
            FUTURE GADGET<br />LAB #8
          </p>
        </button>

        {/* Mobile close */}
        {onClose && (
          <button
            onClick={onClose}
            className="text-crt-600 hover:text-neon-500 transition-colors lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Divergence Meter */}
      <div
        className="mx-4 my-4 p-3 border"
        style={{
          borderColor: `${divergenceColor}44`,
          boxShadow:   isShifting ? `0 0 16px ${divergenceColor}33` : "none",
          transition:  "all 0.3s",
        }}
      >
        <p className="font-mono text-[10px] text-crt-600 tracking-[0.2em] mb-1">
          DIVERGENCE METER
        </p>
        <p
          className="font-diverge text-2xl tabular-nums tracking-wider"
          style={{
            color:       divergenceColor,
            textShadow:  `0 0 10px ${divergenceColor}88`,
            transition:  "color 0.3s, text-shadow 0.3s",
          }}
        >
          {divergence.toFixed(6)}
          <span className="text-sm ml-1">%</span>
        </p>
        <p
          className="font-mono text-[9px] tracking-widest mt-1"
          style={{ color: `${divergenceColor}99` }}
        >
          {divergenceLabel.replace(/_/g, " ")}
        </p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <button
              key={item.href}
              onClick={() => navigate(item.href)}
              className={`
                w-full flex items-center gap-3 px-3 py-2.5 text-left
                font-mono text-sm transition-all duration-150 group
                ${isActive
                  ? item.danger
                    ? "bg-sern-950/40 text-sern-400 border-l-2 border-sern-500"
                    : "bg-neon-950/40 text-neon-400 border-l-2 border-neon-500"
                  : item.danger
                    ? "text-sern-700 hover:text-sern-400 hover:bg-sern-950/20 border-l-2 border-transparent"
                    : "text-crt-500 hover:text-neon-400 hover:bg-neon-950/20 border-l-2 border-transparent"
                }
              `}
            >
              <span className={`
                transition-colors
                ${isActive
                  ? item.danger ? "text-sern-400" : "text-neon-500"
                  : item.danger
                    ? "text-sern-800 group-hover:text-sern-400"
                    : "text-crt-700 group-hover:text-neon-500"
                }
              `}>
                {item.icon}
              </span>
              <span className="flex-1 tracking-wide">{item.label}</span>
              {item.badge && (
                <span className="text-[9px] font-pixel px-1.5 py-0.5 bg-neon-950/60 text-neon-500 border border-neon-800">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Member info + sign out */}
      <div className="border-t border-neon-900/50 p-4 space-y-3 shrink-0">
        {/* Online status */}
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: isConnected ? "#00ff00" : "#555" }}
          />
          <span className="font-mono text-xs text-crt-600">
            {isConnected ? `${onlineCount} member${onlineCount !== 1 ? "s" : ""} online` : "disconnected"}
          </span>
        </div>

        {/* Member info */}
        <div className="flex items-center gap-3">
          <span className="member-badge shrink-0">
            #{String(member.memberNumber).padStart(3, "0")}
          </span>
          <div className="min-w-0">
            <p className="font-mono text-sm text-neon-500 truncate">{member.nickname}</p>
            <p className="font-mono text-[10px] text-crt-600 truncate">{member.title}</p>
          </div>
        </div>

        {/* Sign out */}
        <button
          onClick={onSignOut}
          className="
            w-full flex items-center gap-2 px-3 py-2
            font-mono text-xs text-crt-600 hover:text-sern-400
            border border-transparent hover:border-sern-900/50
            transition-all duration-150
          "
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>SIGN OUT</span>
        </button>
      </div>
    </div>
  );
}
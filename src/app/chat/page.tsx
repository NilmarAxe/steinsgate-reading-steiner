"use client";

// =============================================================================
// src/app/chat/page.tsx
// Future Gadget Lab — Real-time Chat
// Socket.io powered chat with rooms, typing indicators and themed messages.
// El Psy Kongroo.
// =============================================================================

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  KeyboardEvent,
} from "react";
import { useSession }              from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  MessageSquare,
  Users,
  Hash,
  CornerDownLeft,
  X,
  AlertTriangle,
  Zap,
  GitBranch,
  Terminal,
}  from "lucide-react";

import { getSocket, connectSocket } from "@/lib/socket";
import type {
  ChatMessagePayload,
  TypingPayload,
  LabMemberPresence,
}                                   from "@/lib/socket";
import type { ChatRoom }            from "@/types";
import { SOUNDS }                   from "@/constants";
import { useSound }                 from "use-sound";

// ---------------------------------------------------------------------------
// Message type icons
// ---------------------------------------------------------------------------

const MSG_ICONS: Record<string, React.ReactNode> = {
  TEXT:       null,
  SYSTEM:     <Terminal   className="w-3 h-3" />,
  DMAIL:      <Zap        className="w-3 h-3" />,
  DIVERGENCE: <GitBranch  className="w-3 h-3" />,
  ALERT:      <AlertTriangle className="w-3 h-3" />,
};

const MSG_COLORS: Record<string, string> = {
  TEXT:       "#00ff00",
  SYSTEM:     "#555555",
  DMAIL:      "#ffcc00",
  DIVERGENCE: "#3b82f6",
  ALERT:      "#c8102e",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatPage() {
  const { data: session }         = useSession();
  const memberId                  = session?.user.memberId ?? "";
  const nickname                  = session?.user.nickname ?? "";

  // Rooms
  const [rooms, setRooms]         = useState<ChatRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<ChatRoom | null>(null);

  // Messages
  const [messages, setMessages]   = useState<ChatMessagePayload[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Input
  const [input, setInput]         = useState("");
  const [replyTo, setReplyTo]     = useState<ChatMessagePayload | null>(null);
  const [sending, setSending]     = useState(false);

  // Presence / typing
  const [onlineMembers, setOnlineMembers] = useState<LabMemberPresence[]>([]);
  const [typingUsers, setTypingUsers]     = useState<string[]>([]);
  const typingTimerRef                    = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef                       = useRef(false);

  // UI
  const [showMembers, setShowMembers] = useState(false);
  const messagesEndRef                = useRef<HTMLDivElement>(null);
  const inputRef                      = useRef<HTMLTextAreaElement>(null);

  // Sound
  const [playReceive] = useSound(SOUNDS.DMAIL_RECEIVE, { volume: 0.3 });

  // -------------------------------------------------------------------------
  // Fetch rooms
  // -------------------------------------------------------------------------

  useEffect(() => {
    const fetchRooms = async () => {
      try {
        const res  = await fetch("/api/chat/rooms");
        const data = await res.json() as { data: ChatRoom[] };
        setRooms(data.data ?? []);
        if (data.data?.length) setActiveRoom(data.data[0] ?? null);
      } catch (err) {
        console.error("[Chat] Failed to fetch rooms:", err);
      }
    };
    void fetchRooms();
  }, []);

  // -------------------------------------------------------------------------
  // Load message history when room changes
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!activeRoom) return;

    const fetchHistory = async () => {
      setHistoryLoading(true);
      setMessages([]);
      try {
        const res  = await fetch(`/api/chat/rooms/${activeRoom.id}/messages?pageSize=50`);
        const data = await res.json() as { data: { data: ChatMessagePayload[] } };
        setMessages((data.data?.data ?? []).reverse());
      } catch (err) {
        console.error("[Chat] Failed to fetch history:", err);
      } finally {
        setHistoryLoading(false);
      }
    };

    void fetchHistory();
  }, [activeRoom]);

  // -------------------------------------------------------------------------
  // Socket.io
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!memberId || !session) return;

    const socket = connectSocket(memberId);

    // Join active room
    if (activeRoom) {
      socket.emit("chat:join", activeRoom.id);
    }

    // Incoming message
    socket.on("chat:message", (payload: ChatMessagePayload) => {
      if (payload.roomId !== activeRoom?.id) return;
      setMessages((prev) => {
        // Deduplicate by id
        if (prev.some((m) => m.id === payload.id)) return prev;
        return [...prev, payload];
      });
      if (payload.authorId !== memberId) playReceive();
    });

    // Message deleted
    socket.on("chat:message:delete", (messageId: string, roomId: string) => {
      if (roomId !== activeRoom?.id) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, content: "[message deleted]", type: "SYSTEM" } : m
        )
      );
    });

    // Typing indicators
    socket.on("chat:typing", (payload: TypingPayload) => {
      if (payload.roomId !== activeRoom?.id) return;
      if (payload.memberId === memberId) return;
      setTypingUsers((prev) =>
        payload.isTyping
          ? prev.includes(payload.nickname) ? prev : [...prev, payload.nickname]
          : prev.filter((n) => n !== payload.nickname)
      );
    });

    // Presence
    socket.on("presence:list",  (members: LabMemberPresence[]) => setOnlineMembers(members));
    socket.on("presence:join",  (m: LabMemberPresence)         => setOnlineMembers((prev) => [...prev.filter((p) => p.memberId !== m.memberId), m]));
    socket.on("presence:leave", (id: string)                   => setOnlineMembers((prev) => prev.filter((p) => p.memberId !== id)));

    return () => {
      if (activeRoom) socket.emit("chat:leave", activeRoom.id);
      socket.off("chat:message");
      socket.off("chat:message:delete");
      socket.off("chat:typing");
      socket.off("presence:list");
      socket.off("presence:join");
      socket.off("presence:leave");
    };
  }, [memberId, session, activeRoom, playReceive]);

  // -------------------------------------------------------------------------
  // Auto-scroll
  // -------------------------------------------------------------------------

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // -------------------------------------------------------------------------
  // Switch room
  // -------------------------------------------------------------------------

  const switchRoom = useCallback((room: ChatRoom) => {
    const socket = getSocket();
    if (activeRoom) socket.emit("chat:leave", activeRoom.id);
    socket.emit("chat:join", room.id);
    setActiveRoom(room);
    setReplyTo(null);
    setInput("");
    setTypingUsers([]);
  }, [activeRoom]);

  // -------------------------------------------------------------------------
  // Typing indicator
  // -------------------------------------------------------------------------

  const handleTyping = () => {
    if (!activeRoom) return;
    const socket = getSocket();

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit("chat:typing", { roomId: activeRoom.id, isTyping: true });
    }

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.emit("chat:typing", { roomId: activeRoom.id, isTyping: false });
    }, 2000);
  };

  // -------------------------------------------------------------------------
  // Send message
  // -------------------------------------------------------------------------

  const handleSend = useCallback(async () => {
    const content = input.trim();
    if (!content || !activeRoom || sending) return;

    setSending(true);
    setInput("");
    setReplyTo(null);

    // Stop typing indicator
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    isTypingRef.current = false;
    getSocket().emit("chat:typing", { roomId: activeRoom.id, isTyping: false });

    try {
      const socket = getSocket();
      socket.emit("chat:send", {
        content,
        roomId:    activeRoom.id,
        replyToId: replyTo?.id ?? null,
        type:      "TEXT",
      });
    } catch (err) {
      console.error("[Chat] Send error:", err);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }, [input, activeRoom, sending, replyTo]);

  // -------------------------------------------------------------------------
  // Keyboard shortcuts
  // -------------------------------------------------------------------------

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const onlineCount = onlineMembers.filter((m) => m.isOnline).length;

  return (
    <div className="max-w-7xl mx-auto h-[calc(100vh-8rem)] flex gap-4">

      {/* ------------------------------------------------------------------ */}
      {/* Room list — left panel                                             */}
      {/* ------------------------------------------------------------------ */}
      <aside className="hidden md:flex flex-col w-56 shrink-0 border border-neon-900/30 bg-lab-900/50">
        <div className="p-3 border-b border-neon-900/30">
          <p className="font-pixel text-[9px] text-neon-700 tracking-widest">
            CHANNELS
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {rooms.map((room) => (
            <button
              key={room.id}
              onClick={() => switchRoom(room)}
              className={`
                w-full flex items-center gap-2 px-3 py-2 text-left
                font-mono text-xs transition-all duration-150
                ${activeRoom?.id === room.id
                  ? "bg-neon-950/40 text-neon-400 border-l-2 border-neon-500"
                  : "text-crt-600 hover:text-neon-500 hover:bg-neon-950/20 border-l-2 border-transparent"
                }
              `}
            >
              <Hash className="w-3 h-3 shrink-0" />
              <span className="truncate">{room.name}</span>
            </button>
          ))}
        </div>

        {/* Online members */}
        <div className="border-t border-neon-900/30 p-3">
          <button
            onClick={() => setShowMembers((v) => !v)}
            className="flex items-center gap-2 w-full text-left"
          >
            <Users className="w-3 h-3 text-neon-700" />
            <span className="font-pixel text-[9px] text-neon-700 tracking-widest">
              ONLINE — {onlineCount}
            </span>
          </button>

          <AnimatePresence>
            {showMembers && (
              <motion.div
                className="mt-2 space-y-1"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{    height: 0, opacity: 0 }}
              >
                {onlineMembers.filter((m) => m.isOnline).map((m) => (
                  <div key={m.memberId} className="flex items-center gap-2 px-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-neon-500 shrink-0"
                      style={{ boxShadow: "0 0 4px #00ff00" }} />
                    <span className="font-mono text-[10px] text-neon-600 truncate">
                      {m.nickname}
                    </span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </aside>

      {/* ------------------------------------------------------------------ */}
      {/* Chat main area                                                      */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex-1 flex flex-col min-w-0 border border-neon-900/30 bg-lab-900/30">

        {/* Channel header */}
        <div className="h-12 flex items-center justify-between px-4 border-b border-neon-900/30 shrink-0">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-neon-700" />
            <span className="font-mono text-sm text-neon-500">
              {activeRoom?.name ?? "Select a channel"}
            </span>
            {activeRoom?.description && (
              <span className="hidden sm:block font-mono text-xs text-crt-600 border-l border-neon-900/30 pl-2 ml-1">
                {activeRoom.description}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-crt-600">
              {onlineCount} online
            </span>
            <button
              onClick={() => setShowMembers((v) => !v)}
              className="md:hidden text-crt-600 hover:text-neon-500 transition-colors"
            >
              <Users className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1 terminal-scroll">
          {historyLoading ? (
            <div className="flex items-center justify-center h-full">
              <p className="font-mono text-sm text-crt-600 animate-pulse">
                Loading transmission history...
              </p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <MessageSquare className="w-10 h-10 text-neon-900" />
              <p className="font-mono text-sm text-crt-600">
                No messages in this channel yet.
              </p>
              <p className="font-mono text-xs text-crt-700">
                Be the first to transmit.
              </p>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => (
                <MessageRow
                  key={msg.id}
                  message={msg}
                  isOwn={msg.authorId === memberId}
                  showAuthor={
                    idx === 0 ||
                    messages[idx - 1]?.authorId !== msg.authorId ||
                    messages[idx - 1]?.type !== "TEXT"
                  }
                  onReply={() => setReplyTo(msg)}
                />
              ))}

              {/* Typing indicator */}
              <AnimatePresence>
                {typingUsers.length > 0 && (
                  <motion.div
                    className="flex items-center gap-2 px-2 py-1"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{    opacity: 0 }}
                  >
                    <TypingDots />
                    <span className="font-mono text-xs text-crt-600">
                      {typingUsers.join(", ")}
                      {typingUsers.length === 1 ? " is" : " are"} typing...
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Reply preview */}
        <AnimatePresence>
          {replyTo && (
            <motion.div
              className="flex items-center gap-3 px-4 py-2 border-t border-neon-900/30 bg-neon-950/20"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{    height: 0, opacity: 0 }}
            >
              <CornerDownLeft className="w-3.5 h-3.5 text-neon-700 shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="font-mono text-[10px] text-neon-600">
                  Replying to {replyTo.authorNickname}
                </span>
                <p className="font-mono text-xs text-crt-600 truncate">
                  {replyTo.content}
                </p>
              </div>
              <button
                onClick={() => setReplyTo(null)}
                className="text-crt-600 hover:text-sern-400 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input area */}
        <div className="border-t border-neon-900/30 p-3 shrink-0">
          <div className="flex items-end gap-3">
            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => { setInput(e.target.value); handleTyping(); }}
                onKeyDown={handleKeyDown}
                placeholder={`Message #${activeRoom?.name ?? "..."}`}
                rows={1}
                maxLength={2000}
                disabled={!activeRoom || sending}
                className="
                  w-full bg-lab-800 border border-neon-900/50
                  focus:border-neon-700/70 focus:outline-none
                  text-neon-400 font-mono text-sm
                  px-4 py-3 resize-none leading-relaxed
                  placeholder:text-crt-700
                  transition-colors duration-200
                  disabled:opacity-40
                "
                style={{
                  minHeight: "46px",
                  maxHeight: "140px",
                  height:    "auto",
                }}
                onInput={(e) => {
                  const t = e.currentTarget;
                  t.style.height = "auto";
                  t.style.height = `${Math.min(t.scrollHeight, 140)}px`;
                }}
              />
              <span className="absolute bottom-2 right-3 font-mono text-[10px] text-crt-800">
                {input.length}/2000
              </span>
            </div>

            <motion.button
              onClick={() => void handleSend()}
              disabled={!input.trim() || !activeRoom || sending}
              className="
                flex items-center justify-center w-11 h-11 shrink-0
                border border-neon-700/50 bg-neon-950/30
                text-neon-500 hover:bg-neon-500 hover:text-lab-900
                disabled:opacity-30 disabled:cursor-not-allowed
                transition-all duration-200
              "
              whileTap={{ scale: 0.95 }}
            >
              <Send className="w-4 h-4" />
            </motion.button>
          </div>

          <p className="font-mono text-[10px] text-crt-800 mt-1.5 pl-1">
            Enter to send · Shift+Enter for new line
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MessageRow
// ---------------------------------------------------------------------------

function MessageRow({
  message,
  isOwn,
  showAuthor,
  onReply,
}: {
  message:    ChatMessagePayload;
  isOwn:      boolean;
  showAuthor: boolean;
  onReply:    () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const isSystem = message.type !== "TEXT";
  const color    = MSG_COLORS[message.type] ?? "#00ff00";
  const icon     = MSG_ICONS[message.type];

  // System / special messages
  if (isSystem) {
    return (
      <div className="flex items-center gap-2 py-0.5 px-2 text-center justify-center">
        <span style={{ color }} className="opacity-60">{icon}</span>
        <p className="font-mono text-xs" style={{ color, opacity: 0.7 }}>
          {message.content}
        </p>
      </div>
    );
  }

  return (
    <div
      className="group relative flex flex-col"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Author header */}
      {showAuthor && (
        <div className="flex items-center gap-2 mt-2 mb-0.5 px-2">
          {/* Avatar */}
          <div className="w-5 h-5 border border-neon-900/50 flex items-center justify-center bg-lab-700 shrink-0">
            <span className="font-pixel text-[7px] text-neon-700">
              {String(message.authorNumber).padStart(2, "0")}
            </span>
          </div>
          <span
            className={`font-mono text-xs font-medium ${isOwn ? "text-neon-400" : "text-crt-300"}`}
          >
            {message.authorNickname}
          </span>
          <span className="font-mono text-[10px] text-crt-700">
            {new Date(message.createdAt).toLocaleTimeString("en-US", {
              hour:   "2-digit",
              minute: "2-digit",
              hour12: false,
            })}
          </span>
          {message.divergenceAtSend !== null && (
            <span className="font-mono text-[9px] text-crt-800">
              ∿ {message.divergenceAtSend?.toFixed(4)}
            </span>
          )}
        </div>
      )}

      {/* Reply context */}
      {message.replyToId && (
        <div className="ml-8 mb-0.5 px-2 border-l-2 border-neon-900/50">
          <p className="font-mono text-[10px] text-crt-700 truncate">
            ↩ Reply
          </p>
        </div>
      )}

      {/* Content */}
      <div className="px-2 ml-5 group">
        <p
          className="font-mono text-sm leading-relaxed whitespace-pre-wrap break-words"
          style={{ color: isOwn ? "#00cc00" : "#a0a0a0" }}
        >
          {message.content}
        </p>
      </div>

      {/* Reply button */}
      <AnimatePresence>
        {hovered && (
          <motion.button
            className="
              absolute right-2 top-0 translate-y-1/2
              flex items-center gap-1 px-2 py-1
              bg-lab-800 border border-neon-900/50
              font-mono text-[10px] text-crt-600
              hover:text-neon-500 hover:border-neon-800/50
              transition-colors
            "
            onClick={onReply}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{    opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.1 }}
          >
            <CornerDownLeft className="w-2.5 h-2.5" />
            reply
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TypingDots
// ---------------------------------------------------------------------------

function TypingDots() {
  return (
    <div className="flex items-center gap-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-1 h-1 rounded-full bg-neon-700"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{
            duration: 1.2,
            repeat:   Infinity,
            delay:    i * 0.2,
          }}
        />
      ))}
    </div>
  );
}
"use client";

// =============================================================================
// src/app/lab/chat/page.tsx
// Future Gadget Lab — Real-time Chat
// Messages are sent through the REST API (works even if the real-time server is
// asleep). The Socket.io server delivers new messages, typing indicators and
// presence to everyone in the room.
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
// Types
// ---------------------------------------------------------------------------

interface ChatMessage {
  id:               string;
  content:          string;
  type:             string;
  authorId:         string;
  authorNickname:   string;
  authorNumber:     number;
  authorAvatar?:    string | null;
  roomId:           string;
  replyToId:        string | null;
  divergenceAtSend: number | null;
  createdAt:        string;
  author?: {
    id:           string;
    memberNumber: number;
    nickname:     string;
    title:        string;
    avatarUrl:    string | null;
    isOnline:     boolean;
    role:         string;
  };
}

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
  const { data: session }   = useSession();
  const memberId            = session?.user.memberId ?? "";
  const nickname            = session?.user.nickname ?? "";

  // Rooms
  const [rooms, setRooms]               = useState<ChatRoom[]>([]);
  const [activeRoom, setActiveRoom]     = useState<ChatRoom | null>(null);

  // Messages
  const [messages, setMessages]         = useState<ChatMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Input
  const [input, setInput]               = useState("");
  const [replyTo, setReplyTo]           = useState<ChatMessage | null>(null);
  const [sending, setSending]           = useState(false);
  const [error, setError]               = useState<string | null>(null);

  // Presence / typing
  const [onlineMembers, setOnlineMembers] = useState<LabMemberPresence[]>([]);
  const [typingUsers, setTypingUsers]     = useState<string[]>([]);
  const typingTimerRef                    = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef                       = useRef(false);

  // UI
  const [showMembers, setShowMembers]   = useState(false);
  const messagesEndRef                  = useRef<HTMLDivElement>(null);
  const inputRef                        = useRef<HTMLTextAreaElement>(null);
  const historyRequestRef               = useRef(0);

  // Sound
  const [playReceive] = useSound(SOUNDS.DMAIL_RECEIVE, { volume: 0.3 });

  // Keep the latest sound function in a ref, so the socket effect below does not
  // restart every time the sound finishes loading
  const playReceiveRef = useRef(playReceive);
  useEffect(() => { playReceiveRef.current = playReceive; }, [playReceive]);

  // -------------------------------------------------------------------------
  // Fetch rooms
  // -------------------------------------------------------------------------
  useEffect(() => {
    void (async () => {
      try {
        const res  = await fetch("/api/chat/rooms");
        const data = await res.json() as { data: ChatRoom[] };
        setRooms(data.data ?? []);
        if (data.data?.length) setActiveRoom(data.data[0] ?? null);
      } catch (err) {
        console.error("[Chat] rooms:", err);
      }
    })();
  }, []);

  // -------------------------------------------------------------------------
  // Load message history
  // -------------------------------------------------------------------------
  const loadHistory = useCallback(async (roomId: string, showLoading: boolean) => {
    // Ignore answers that arrive after the user switched to another room
    const requestId = ++historyRequestRef.current;

    if (showLoading) {
      setHistoryLoading(true);
      setMessages([]);
      setError(null);
    }

    try {
      const res  = await fetch(`/api/chat/rooms/${roomId}/messages?pageSize=50`);
      const data = await res.json() as { data: { data: ChatMessage[] } };
      if (requestId !== historyRequestRef.current) return;

      const msgs = data.data?.data ?? [];
      // API returns newest first — reverse for display
      setMessages([...msgs].reverse());
    } catch (err) {
      console.error("[Chat] history:", err);
    } finally {
      if (showLoading && requestId === historyRequestRef.current) {
        setHistoryLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeRoom) return;
    void loadHistory(activeRoom.id, true);
  }, [activeRoom, loadHistory]);

  // -------------------------------------------------------------------------
  // Socket.io — real-time delivery, typing indicators and presence
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!memberId) return;

    const socket = connectSocket(memberId);
    const roomId = activeRoom?.id;

    // The server forgets room membership whenever a socket reconnects, so
    // the room is joined again on every (re)connection
    const joinAndSync = () => {
      if (roomId) socket.emit("chat:join", roomId);
      socket.emit("presence:ping");
    };

    // Already connected: join right away. Otherwise the "connect" event does it.
    if (socket.connected) joinAndSync();

    const handleConnect = () => {
      joinAndSync();
      // Messages sent while the socket was offline were missed — reload them
      if (roomId) void loadHistory(roomId, false);
    };

    // Incoming message
    const handleMessage = (payload: ChatMessagePayload) => {
      if (payload.roomId !== roomId) return;
      setMessages((prev) => {
        // Deduplicate by id (the sender also gets the message from the REST reply)
        if (prev.some((m) => m.id === payload.id)) return prev;
        return [...prev, payload];
      });
      if (payload.authorId !== memberId) playReceiveRef.current();
    };

    // Message deleted
    const handleDelete = (messageId: string, deletedRoomId: string) => {
      if (deletedRoomId !== roomId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, content: "[message deleted]", type: "SYSTEM" } : m
        )
      );
    };

    // Typing indicators
    const handleTypingEvent = (payload: TypingPayload) => {
      if (payload.roomId !== roomId) return;
      if (payload.memberId === memberId) return;
      setTypingUsers((prev) =>
        payload.isTyping
          ? prev.includes(payload.nickname) ? prev : [...prev, payload.nickname]
          : prev.filter((n) => n !== payload.nickname)
      );
    };

    // Presence
    const handlePresenceList  = (members: LabMemberPresence[]) => setOnlineMembers(members);
    const handlePresenceJoin  = (m: LabMemberPresence) =>
      setOnlineMembers((prev) => [...prev.filter((p) => p.memberId !== m.memberId), m]);
    const handlePresenceLeave = (id: string) =>
      setOnlineMembers((prev) => prev.filter((p) => p.memberId !== id));

    socket.on("connect",             handleConnect);
    socket.on("chat:message",        handleMessage);
    socket.on("chat:message:delete", handleDelete);
    socket.on("chat:typing",         handleTypingEvent);
    socket.on("presence:list",       handlePresenceList);
    socket.on("presence:join",       handlePresenceJoin);
    socket.on("presence:leave",      handlePresenceLeave);

    return () => {
      if (roomId && socket.connected) socket.emit("chat:leave", roomId);
      socket.off("connect",             handleConnect);
      socket.off("chat:message",        handleMessage);
      socket.off("chat:message:delete", handleDelete);
      socket.off("chat:typing",         handleTypingEvent);
      socket.off("presence:list",       handlePresenceList);
      socket.off("presence:join",       handlePresenceJoin);
      socket.off("presence:leave",      handlePresenceLeave);
    };
  }, [memberId, activeRoom, loadHistory]);

  // -------------------------------------------------------------------------
  // Auto-scroll
  // -------------------------------------------------------------------------
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // -------------------------------------------------------------------------
  // Stop the typing timer when leaving the page
  // -------------------------------------------------------------------------
  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  // -------------------------------------------------------------------------
  // Switch room (joining and leaving the socket room is handled by the effect)
  // -------------------------------------------------------------------------
  const switchRoom = useCallback((room: ChatRoom) => {
    setActiveRoom(room);
    setReplyTo(null);
    setInput("");
    setError(null);
    setTypingUsers([]);
  }, []);

  // -------------------------------------------------------------------------
  // Typing indicator
  // -------------------------------------------------------------------------
  const handleTyping = () => {
    if (!activeRoom) return;
    const socket = getSocket();
    if (!socket.connected) return;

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
  // Send message via REST API
  // -------------------------------------------------------------------------
  const handleSend = useCallback(async () => {
    const content = input.trim();
    if (!content || !activeRoom || sending) return;

    setSending(true);
    const savedInput = input;
    setInput("");
    setReplyTo(null);
    setError(null);

    // Stop typing indicator
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      const socket = getSocket();
      if (socket.connected) {
        socket.emit("chat:typing", { roomId: activeRoom.id, isTyping: false });
      }
    }

    try {
      const res = await fetch(`/api/chat/rooms/${activeRoom.id}/messages`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          content,
          type:      "TEXT",
          replyToId: replyTo?.id ?? null,
        }),
      });

      const data = await res.json() as { data?: ChatMessage; error?: string };

      if (!res.ok) {
        setError(data.error ?? "Failed to send message");
        setInput(savedInput);
        return;
      }

      if (data.data) {
        // Build message from response + session data
        const msg: ChatMessage = {
          ...data.data,
          authorId:        data.data.authorId        ?? memberId,
          authorNickname:  data.data.authorNickname  ?? nickname,
          authorNumber:    data.data.authorNumber     ?? (session?.user.memberNumber ?? 0),
          divergenceAtSend:data.data.divergenceAtSend ?? null,
        };
        // The real-time server may already have delivered this message
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
      }
    } catch (err) {
      console.error("[Chat] send:", err);
      setError("Transmission failed — temporal anomaly");
      setInput(savedInput);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }, [input, activeRoom, sending, replyTo, memberId, nickname, session]);

  // -------------------------------------------------------------------------
  // Keyboard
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

        {/* Error banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              className="flex items-center gap-2 px-4 py-2 bg-sern-950/20 border-b border-sern-900/30 font-mono text-xs text-sern-400"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{    height: 0, opacity: 0 }}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              {error}
              <button onClick={() => setError(null)} className="ml-auto">
                <X className="w-3 h-3" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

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
  message, isOwn, showAuthor, onReply,
}: {
  message:    ChatMessage;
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
      <div className="flex items-center gap-2 py-0.5 px-2 justify-center">
        <span style={{ color }} className="opacity-60">{icon}</span>
        <p className="font-mono text-xs" style={{ color, opacity: 0.7 }}>{message.content}</p>
      </div>
    );
  }

  const authorNickname = message.author?.nickname ?? message.authorNickname ?? "Unknown";
  const authorNumber   = message.author?.memberNumber ?? message.authorNumber ?? 0;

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
              {String(authorNumber).padStart(2, "0")}
            </span>
          </div>
          <span className={`font-mono text-xs font-medium ${isOwn ? "text-neon-400" : "text-crt-300"}`}>
            {authorNickname}
          </span>
          <span className="font-mono text-[10px] text-crt-700">
            {new Date(message.createdAt).toLocaleTimeString("en-US", {
              hour: "2-digit", minute: "2-digit", hour12: false,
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
      <div className="px-2 ml-5">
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
              hover:text-neon-500 hover:border-neon-800/50 transition-colors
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
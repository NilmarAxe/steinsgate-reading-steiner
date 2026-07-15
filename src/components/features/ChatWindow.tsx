"use client";

// =============================================================================
// src/components/features/ChatWindow.tsx
// Chat Window — Reusable Lab Communication Component
// Embeddable anywhere — sidebar widget, modal, full page.
// Socket.io messages, typing indicators, reply threading and reactions.
// El Psy Kongroo.
// =============================================================================

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  KeyboardEvent,
  forwardRef,
  useImperativeHandle,
} from "react";
import { useSession }              from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { useSound }                from "use-sound";
import {
  Send,
  CornerDownLeft,
  X,
  Hash,
  Users,
  Wifi,
  WifiOff,
  AlertTriangle,
  Zap,
  GitBranch,
  Terminal,
  Smile,
}                                  from "lucide-react";

import { getSocket, connectSocket }  from "@/lib/socket";
import type {
  ChatMessagePayload,
  TypingPayload,
  LabMemberPresence,
}                                    from "@/lib/socket";
import { SOUNDS }                    from "@/constants";

// ---------------------------------------------------------------------------
// Message type metadata
// ---------------------------------------------------------------------------

const MSG_META: Record<
  ChatMessagePayload["type"],
  { icon: React.ReactNode | null; color: string; bg: string }
> = {
  TEXT:       { icon: null,                                   color: "#a0a0a0", bg: "transparent" },
  SYSTEM:     { icon: <Terminal   className="w-3 h-3" />,     color: "#555555", bg: "transparent" },
  DMAIL:      { icon: <Zap        className="w-3 h-3" />,     color: "#ffcc00", bg: "#ffcc0008"   },
  DIVERGENCE: { icon: <GitBranch  className="w-3 h-3" />,     color: "#3b82f6", bg: "#3b82f608"   },
  ALERT:      { icon: <AlertTriangle className="w-3 h-3" />,  color: "#c8102e", bg: "#c8102e08"   },
};

// ---------------------------------------------------------------------------
// Quick reactions
// ---------------------------------------------------------------------------

const REACTIONS = ["🧪", "⚡", "📡", "✦", "🌀", "👁️"] as const;

// ---------------------------------------------------------------------------
// Props / handle
// ---------------------------------------------------------------------------

export interface ChatWindowProps {
  /** Socket.io room ID */
  roomId:        string;
  /** Display name for the room */
  roomName?:     string;
  /** Compact mode — no header, smaller fonts */
  compact?:      boolean;
  /** Height in px */
  height?:       number;
  /** Show online member list */
  showPresence?: boolean;
  /** Max messages to keep in memory */
  maxMessages?:  number;
  /** Show message timestamps */
  showTimestamps?:boolean;
  /** Placeholder text for input */
  placeholder?:  string;
  /** Called when a message is sent */
  onMessage?:    (msg: ChatMessagePayload) => void;
  className?:    string;
}

export interface ChatWindowHandle {
  /** Programmatically append a system message */
  appendMessage:  (msg: ChatMessagePayload) => void;
  /** Clear all messages */
  clearMessages:  () => void;
  /** Focus the input */
  focusInput:     () => void;
  /** Scroll to bottom */
  scrollToBottom: () => void;
}

// ---------------------------------------------------------------------------
// Typing dots
// ---------------------------------------------------------------------------

function TypingDots() {
  return (
    <div className="flex items-center gap-0.5 py-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-1 h-1 rounded-full bg-neon-700 block"
          animate={{ opacity: [0.3, 1, 0.3], scale: [1, 1.2, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Single message
// ---------------------------------------------------------------------------

function MessageBubble({
  msg,
  isOwn,
  showAuthor,
  showTimestamp,
  onReply,
  compact,
}: {
  msg:           ChatMessagePayload;
  isOwn:         boolean;
  showAuthor:    boolean;
  showTimestamp: boolean;
  onReply:       (msg: ChatMessagePayload) => void;
  compact:       boolean;
}) {
  const [showActions, setShowActions] = useState(false);
  const meta = MSG_META[msg.type];

  // System / special messages
  if (msg.type !== "TEXT") {
    return (
      <div
        className="flex items-center justify-center gap-2 py-1 mx-2"
        style={{ background: meta.bg, borderRadius: 2 }}
      >
        <span style={{ color: meta.color }} className="opacity-70">{meta.icon}</span>
        <p
          className="font-mono text-[11px] text-center"
          style={{ color: meta.color, opacity: 0.8 }}
        >
          {msg.content}
        </p>
      </div>
    );
  }

  return (
    <div
      className="group relative px-3"
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {/* Author + timestamp */}
      {showAuthor && (
        <div className="flex items-center gap-2 mt-2 mb-0.5">
          {/* Avatar chip */}
          <div className="w-5 h-5 border border-neon-900/50 flex items-center justify-center bg-lab-700 shrink-0">
            <span className="font-pixel text-[7px] text-neon-700">
              {String(msg.authorNumber).padStart(2, "0")}
            </span>
          </div>
          <span
            className={`font-mono ${compact ? "text-[11px]" : "text-xs"} font-medium`}
            style={{ color: isOwn ? "#00ff00" : "#a0a0a0" }}
          >
            {msg.authorNickname}
          </span>
          {showTimestamp && (
            <span className="font-mono text-[9px] text-crt-700">
              {new Date(msg.createdAt).toLocaleTimeString("en-US", {
                hour:   "2-digit",
                minute: "2-digit",
                hour12: false,
              })}
            </span>
          )}
          {msg.divergenceAtSend !== null && !compact && (
            <span className="font-mono text-[9px] text-crt-800">
              ∿{msg.divergenceAtSend?.toFixed(4)}
            </span>
          )}
        </div>
      )}

      {/* Reply context */}
      {msg.replyToId && (
        <div className="ml-7 mb-0.5 pl-2 border-l-2 border-neon-900/40">
          <p className="font-mono text-[10px] text-crt-700 truncate">
            ↩ Replying to a message
          </p>
        </div>
      )}

      {/* Content */}
      <div className="ml-7">
        <p
          className={`font-mono ${compact ? "text-[11px]" : "text-sm"} leading-relaxed whitespace-pre-wrap break-words`}
          style={{ color: isOwn ? "#00cc00" : "#909090" }}
        >
          {msg.content}
        </p>
        {msg.editedAt && (
          <span className="font-mono text-[9px] text-crt-800">(edited)</span>
        )}
      </div>

      {/* Hover actions */}
      <AnimatePresence>
        {showActions && !compact && (
          <motion.div
            className="absolute right-3 top-0 flex items-center gap-1"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{    opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.1 }}
          >
            <button
              type="button"
              onClick={() => onReply(msg)}
              className="flex items-center gap-1 px-2 py-1 bg-lab-800
                border border-neon-900/50 font-mono text-[10px] text-crt-600
                hover:text-neon-500 hover:border-neon-800/50 transition-colors"
            >
              <CornerDownLeft className="w-2.5 h-2.5" />
              reply
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const ChatWindow = forwardRef<ChatWindowHandle, ChatWindowProps>(
  function ChatWindow(
    {
      roomId,
      roomName      = "Future Gadget Lab",
      compact       = false,
      height        = 480,
      showPresence  = false,
      maxMessages   = 200,
      showTimestamps = true,
      placeholder   = "Transmit a message...",
      onMessage,
      className     = "",
    },
    ref
  ) {
    const { data: session, status } = useSession();
    const memberId = session?.user.memberId ?? "";
    const nickname = session?.user.nickname ?? "";

    const [messages, setMessages]       = useState<ChatMessagePayload[]>([]);
    const [onlineMembers, setOnlineMembers] = useState<LabMemberPresence[]>([]);
    const [typingUsers, setTypingUsers] = useState<string[]>([]);
    const [input, setInput]             = useState("");
    const [replyTo, setReplyTo]         = useState<ChatMessagePayload | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [sending, setSending]         = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef       = useRef<HTMLTextAreaElement>(null);
    const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
    const isTypingRef    = useRef(false);

    const [playReceive] = useSound(SOUNDS.DMAIL_RECEIVE, { volume: 0.25 });

    // -----------------------------------------------------------------------
    // Imperative handle
    // -----------------------------------------------------------------------

    useImperativeHandle(ref, () => ({
      appendMessage(msg) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          const next = [...prev, msg];
          return next.length > maxMessages ? next.slice(-maxMessages) : next;
        });
      },
      clearMessages()  { setMessages([]); },
      focusInput()     { inputRef.current?.focus(); },
      scrollToBottom() { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); },
    }), [maxMessages]);

    // -----------------------------------------------------------------------
    // Fetch history
    // -----------------------------------------------------------------------

    useEffect(() => {
      const fetchHistory = async () => {
        try {
          const res  = await fetch(`/api/chat/rooms/${roomId}/messages?pageSize=50`);
          const data = await res.json() as { data: { data: ChatMessagePayload[] } };
          setMessages((data.data?.data ?? []).reverse());
        } catch { /* silent */ }
      };
      void fetchHistory();
    }, [roomId]);

    // -----------------------------------------------------------------------
    // Socket.io
    // -----------------------------------------------------------------------

    useEffect(() => {
      if (status !== "authenticated" || !memberId) return;

      const socket = connectSocket(memberId);

      socket.on("connect",    () => setIsConnected(true));
      socket.on("disconnect", () => setIsConnected(false));
      setIsConnected(socket.connected);

      socket.emit("chat:join", roomId);

      socket.on("chat:message", (payload: ChatMessagePayload) => {
        if (payload.roomId !== roomId) return;
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.id)) return prev;
          const next = [...prev, payload];
          return next.length > maxMessages ? next.slice(-maxMessages) : next;
        });
        if (payload.authorId !== memberId) playReceive();
        onMessage?.(payload);
      });

      socket.on("chat:message:delete", (msgId: string, rId: string) => {
        if (rId !== roomId) return;
        setMessages((prev) =>
          prev.map((m) => m.id === msgId
            ? { ...m, content: "[message deleted]", type: "SYSTEM" as const }
            : m
          )
        );
      });

      socket.on("chat:typing", (payload: TypingPayload) => {
        if (payload.roomId !== roomId || payload.memberId === memberId) return;
        setTypingUsers((prev) =>
          payload.isTyping
            ? prev.includes(payload.nickname) ? prev : [...prev, payload.nickname]
            : prev.filter((n) => n !== payload.nickname)
        );
      });

      socket.on("presence:list",  (m: LabMemberPresence[]) => setOnlineMembers(m));
      socket.on("presence:join",  (m: LabMemberPresence)   =>
        setOnlineMembers((p) => [...p.filter((x) => x.memberId !== m.memberId), m])
      );
      socket.on("presence:leave", (id: string) =>
        setOnlineMembers((p) => p.filter((x) => x.memberId !== id))
      );

      return () => {
        socket.emit("chat:leave", roomId);
        socket.off("chat:message");
        socket.off("chat:message:delete");
        socket.off("chat:typing");
        socket.off("presence:list");
        socket.off("presence:join");
        socket.off("presence:leave");
      };
    }, [status, memberId, roomId, maxMessages, playReceive, onMessage]);

    // -----------------------------------------------------------------------
    // Auto-scroll
    // -----------------------------------------------------------------------

    useEffect(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    // -----------------------------------------------------------------------
    // Typing indicator
    // -----------------------------------------------------------------------

    const handleTyping = useCallback(() => {
      const socket = getSocket();
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        socket.emit("chat:typing", { roomId, isTyping: true });
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        socket.emit("chat:typing", { roomId, isTyping: false });
      }, 2_000);
    }, [roomId]);

    // -----------------------------------------------------------------------
    // Send message
    // -----------------------------------------------------------------------

    const handleSend = useCallback(async () => {
      const content = input.trim();
      if (!content || sending) return;

      setSending(true);
      setInput("");
      setReplyTo(null);

      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      isTypingRef.current = false;
      getSocket().emit("chat:typing", { roomId, isTyping: false });

      try {
        getSocket().emit("chat:send", {
          content,
          roomId,
          replyToId: replyTo?.id ?? null,
          type:      "TEXT" as const,
        });
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
    }, [input, sending, replyTo, roomId]);

    // -----------------------------------------------------------------------
    // Keyboard
    // -----------------------------------------------------------------------

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void handleSend();
      }
    };

    // -----------------------------------------------------------------------
    // Emoji insert
    // -----------------------------------------------------------------------

    const insertEmoji = (emoji: string) => {
      setInput((v) => v + emoji);
      setShowEmojiPicker(false);
      inputRef.current?.focus();
    };

    // -----------------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------------

    const onlineCount = onlineMembers.filter((m) => m.isOnline).length;

    return (
      <div
        className={`flex flex-col border border-neon-900/30 bg-lab-900/30 ${className}`}
        style={{ height }}
      >
        {/* Header */}
        {!compact && (
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-neon-900/30 shrink-0">
            <div className="flex items-center gap-2">
              <Hash className="w-3.5 h-3.5 text-neon-700" />
              <span className="font-mono text-sm text-neon-500">{roomName}</span>
            </div>
            <div className="flex items-center gap-3">
              {showPresence && (
                <div className="flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-crt-600" />
                  <span className="font-mono text-[10px] text-crt-600">
                    {onlineCount}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1">
                {isConnected
                  ? <Wifi    className="w-3.5 h-3.5 text-neon-600" />
                  : <WifiOff className="w-3.5 h-3.5 text-sern-600" />
                }
              </div>
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto py-2 space-y-0.5 terminal-scroll min-h-0">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
              <Hash className="w-6 h-6 text-neon-900" />
              <p className="font-mono text-xs text-crt-700">
                No messages yet. Be the first to transmit.
              </p>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => (
                <MessageBubble
                  key={msg.id}
                  msg={msg}
                  isOwn={msg.authorId === memberId}
                  showAuthor={
                    idx === 0 ||
                    messages[idx - 1]?.authorId !== msg.authorId ||
                    messages[idx - 1]?.type !== "TEXT"
                  }
                  showTimestamp={showTimestamps}
                  onReply={setReplyTo}
                  compact={compact}
                />
              ))}

              {/* Typing indicator */}
              <AnimatePresence>
                {typingUsers.length > 0 && (
                  <motion.div
                    className="flex items-center gap-2 px-5 py-1"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{    opacity: 0, height: 0 }}
                  >
                    <TypingDots />
                    <span className="font-mono text-[10px] text-crt-600">
                      {typingUsers.slice(0, 2).join(", ")}
                      {typingUsers.length > 2 && ` +${typingUsers.length - 2}`}
                      {" "}
                      {typingUsers.length === 1 ? "is" : "are"} typing...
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
              className="flex items-center gap-2 px-3 py-1.5 border-t border-neon-900/30 bg-neon-950/20 shrink-0"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{    height: 0, opacity: 0 }}
            >
              <CornerDownLeft className="w-3 h-3 text-neon-700 shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="font-mono text-[10px] text-neon-600">
                  Replying to {replyTo.authorNickname}
                </span>
                <p className="font-mono text-[10px] text-crt-600 truncate">
                  {replyTo.content}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="text-crt-600 hover:text-sern-400 transition-colors shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input */}
        <div className="border-t border-neon-900/30 p-2 shrink-0">
          <div className="flex items-end gap-2">
            {/* Emoji picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                className="p-1.5 text-crt-600 hover:text-neon-500 transition-colors"
              >
                <Smile className="w-4 h-4" />
              </button>
              <AnimatePresence>
                {showEmojiPicker && (
                  <motion.div
                    className="absolute bottom-8 left-0 flex gap-1 p-2 border border-neon-900/50 bg-lab-900 z-10"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{    opacity: 0, y: 4 }}
                  >
                    {REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => insertEmoji(emoji)}
                        className="text-lg hover:scale-125 transition-transform"
                      >
                        {emoji}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Text input */}
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); handleTyping(); }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              rows={1}
              maxLength={2000}
              disabled={!isConnected || sending}
              className="
                flex-1 bg-lab-800 border border-neon-900/50
                focus:border-neon-700/60 focus:outline-none
                text-neon-400 font-mono text-xs
                px-3 py-2 resize-none leading-relaxed
                placeholder:text-crt-800
                transition-colors duration-200
                disabled:opacity-40
              "
              style={{
                minHeight: "36px",
                maxHeight: compact ? "80px" : "120px",
              }}
              onInput={(e) => {
                const t = e.currentTarget;
                t.style.height = "auto";
                t.style.height = `${Math.min(t.scrollHeight, compact ? 80 : 120)}px`;
              }}
            />

            {/* Send button */}
            <motion.button
              type="button"
              onClick={() => void handleSend()}
              disabled={!input.trim() || !isConnected || sending}
              className="
                flex items-center justify-center w-9 h-9 shrink-0
                border border-neon-700/40 bg-neon-950/20
                text-neon-500 hover:bg-neon-500 hover:text-lab-900
                disabled:opacity-30 disabled:cursor-not-allowed
                transition-all duration-200
              "
              whileTap={{ scale: 0.92 }}
            >
              <Send className="w-3.5 h-3.5" />
            </motion.button>
          </div>

          {!compact && (
            <p className="font-mono text-[9px] text-crt-800 mt-1 pl-1">
              Enter · Shift+Enter new line
            </p>
          )}
        </div>
      </div>
    );
  }
);

ChatWindow.displayName = "ChatWindow";
export default ChatWindow;
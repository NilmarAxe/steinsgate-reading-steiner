// =============================================================================
// src/lib/socket.ts
// Socket.io — Typed client singleton and shared event contract.
// Used by React components and hooks to connect to the real-time Lab server.
// El Psy Kongroo.
// =============================================================================

import { io, Socket } from "socket.io-client";

// ---------------------------------------------------------------------------
// Shared event payload types
// These types are imported by both the client (this file) and the server
// (src/server/socket.ts) to guarantee a consistent event contract.
// ---------------------------------------------------------------------------

export interface LabMemberPresence {
  memberId:     string;
  nickname:     string;
  avatarUrl:    string | null;
  memberNumber: number;
  isOnline:     boolean;
  lastSeenAt:   string | null;
}

export interface ChatMessagePayload {
  id:               string;
  content:          string;
  type:             "TEXT" | "SYSTEM" | "DMAIL" | "DIVERGENCE" | "ALERT";
  roomId:           string;
  authorId:         string;
  authorNickname:   string;
  authorAvatar:     string | null;
  authorNumber:     number;
  replyToId:        string | null;
  divergenceAtSend: number | null;
  createdAt:        string;
  editedAt:         string | null;
}

export interface DMailNotificationPayload {
  dmailId:         string;
  subject:         string;
  senderId:        string;
  senderNickname:  string;
  recipientId:     string;
  worldLineId:     string;
  divergenceShift: number;
  sentAt:          string;
}

export interface DivergenceUpdatePayload {
  previous:  number;
  current:   number;
  delta:     number;
  timestamp: string;
  triggeredBy?: {
    memberId: string;
    nickname: string;
    dmailId:  string;
  };
}

export interface SernAlertPayload {
  level:     "WARNING" | "CRITICAL" | "OPERATION_URD";
  message:   string;
  timestamp: string;
}

export interface TypingPayload {
  memberId: string;
  nickname: string;
  roomId:   string;
  isTyping: boolean;
}

export interface WorldLineShiftPayload {
  fromWorldLineId:    string;
  toWorldLineId:      string;
  fromDivergence:     number;
  toDivergence:       number;
  triggerDMailId:     string;
  affectedMemberIds:  string[];
  timestamp:          string;
}

// ---------------------------------------------------------------------------
// Typed event maps — enforced on both client and server
// ---------------------------------------------------------------------------

/**
 * Events emitted FROM the server TO clients.
 */
export interface ServerToClientEvents {
  // Chat
  "chat:message":        (payload: ChatMessagePayload) => void;
  "chat:message:delete": (messageId: string, roomId: string) => void;
  "chat:typing":         (payload: TypingPayload) => void;

  // D-Mail
  "dmail:received":      (payload: DMailNotificationPayload) => void;
  "dmail:recalled":      (dmailId: string) => void;

  // Divergence
  "divergence:update":   (payload: DivergenceUpdatePayload) => void;
  "worldline:shift":     (payload: WorldLineShiftPayload) => void;

  // Presence
  "presence:join":       (member: LabMemberPresence) => void;
  "presence:leave":      (memberId: string) => void;
  "presence:list":       (members: LabMemberPresence[]) => void;

  // SERN
  "sern:alert":          (payload: SernAlertPayload) => void;

  // System
  "system:announcement": (message: string) => void;
  "system:error":        (message: string) => void;
  "connect_error":       (err: Error) => void;
}

/**
 * Events emitted FROM clients TO the server.
 */
export interface ClientToServerEvents {
  // Chat
  "chat:send":    (payload: Pick<ChatMessagePayload, "content" | "roomId" | "replyToId" | "type">) => void;
  "chat:delete":  (messageId: string, roomId: string) => void;
  "chat:typing":  (payload: Pick<TypingPayload, "roomId" | "isTyping">) => void;
  "chat:join":    (roomId: string) => void;
  "chat:leave":   (roomId: string) => void;

  // D-Mail
  "dmail:send":   (dmailId: string) => void;
  "dmail:recall": (dmailId: string) => void;

  // Presence
  "presence:ping": () => void;
}

/**
 * Socket.io inter-server events (used internally by the server cluster).
 */
export interface InterServerEvents {
  "divergence:broadcast": (payload: DivergenceUpdatePayload) => void;
}

/**
 * Per-socket data attached by the server on authentication.
 */
export interface SocketData {
  memberId:     string;
  nickname:     string;
  memberNumber: number;
  role:         "LAB_MEMBER" | "ADMIN" | "OBSERVER";
}

// ---------------------------------------------------------------------------
// Typed Socket alias
// ---------------------------------------------------------------------------
export type LabSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// ---------------------------------------------------------------------------
// Client-side singleton
// ---------------------------------------------------------------------------
let socketInstance: LabSocket | null = null;

/**
 * Returns the shared Socket.io client instance.
 * Creates the connection on first call; reuses it on subsequent calls.
 *
 * @param token — NextAuth session token for socket authentication
 */
export function getSocket(token?: string): LabSocket {
  if (socketInstance?.connected) return socketInstance;

  const url =
    process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001";

  socketInstance = io(url, {
    path: "/socket.io",
    transports: ["websocket", "polling"],
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 10_000,
    timeout: 20_000,
    auth: token ? { token } : undefined,
  }) as LabSocket;

  // ---------------------------------------------------------------------------
  // Lifecycle logging (dev only)
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV === "development") {
    socketInstance.on("connect", () => {
      console.info(
        `[Socket] Connected — Lab channel open (id: ${socketInstance?.id})`
      );
    });

    socketInstance.on("disconnect", (reason) => {
      console.warn(`[Socket] Disconnected — reason: ${reason}`);
    });

    socketInstance.on("connect_error", (err) => {
      console.error(`[Socket] Connection error: ${err.message}`);
    });

    socketInstance.on("divergence:update", ({ current, delta }) => {
      console.info(
        `[Socket] Divergence updated → ${current.toFixed(6)} (Δ ${delta > 0 ? "+" : ""}${delta.toFixed(6)})`
      );
    });

    socketInstance.on("sern:alert", ({ level, message }) => {
      console.warn(`[Socket] SERN ALERT [${level}]: ${message}`);
    });
  }

  return socketInstance;
}

/**
 * Connect the singleton socket (call after authentication).
 */
export function connectSocket(token: string): LabSocket {
  const socket = getSocket(token);
  if (!socket.connected) {
    socket.auth = { token };
    socket.connect();
  }
  return socket;
}

/**
 * Gracefully disconnect and destroy the singleton instance.
 * Call on logout or unmount of the root provider.
 */
export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    console.info("[Socket] Disconnected — El Psy Kongroo");
  }
}

/**
 * Check if the socket is currently connected.
 */
export function isSocketConnected(): boolean {
  return socketInstance?.connected ?? false;
}
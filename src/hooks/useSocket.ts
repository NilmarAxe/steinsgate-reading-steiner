"use client";

// =============================================================================
// src/hooks/useSocket.ts
// useSocket — Socket.io Connection Hook
// Manages the Socket.io connection lifecycle, typed event subscriptions,
// connection state, presence tracking and automatic cleanup.
// El Psy Kongroo.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession }                               from "next-auth/react";

import {
  connectSocket,
  disconnectSocket,
  getSocket,
  isSocketConnected,
}                                                   from "@/lib/socket";
import type {
  LabSocket,
  ServerToClientEvents,
  ClientToServerEvents,
  LabMemberPresence,
  ChatMessagePayload,
  DivergenceUpdatePayload,
  SernAlertPayload,
  WorldLineShiftPayload,
  DMailNotificationPayload,
}                                                   from "@/lib/socket";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SocketStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error"
  | "reconnecting";

export interface UseSocketOptions {
  /** Auto-connect on mount (default: true) */
  autoConnect?:     boolean;
  /** Auto-disconnect on unmount (default: false — shared singleton) */
  autoDisconnect?:  boolean;
  /** Fired on connection established */
  onConnect?:       () => void;
  /** Fired on disconnection */
  onDisconnect?:    (reason: string) => void;
  /** Fired on connection error */
  onError?:         (err: Error) => void;
  /** Fired on SERN alert broadcast */
  onSernAlert?:     (payload: SernAlertPayload) => void;
  /** Fired on system announcement */
  onAnnouncement?:  (message: string) => void;
}

export interface UseSocketReturn {
  /** Current connection status */
  status:       SocketStatus;
  /** True when connected */
  isConnected:  boolean;
  /** Socket instance (null when disconnected) */
  socket:       LabSocket | null;
  /** Connect manually */
  connect:      () => void;
  /** Disconnect manually */
  disconnect:   () => void;
  /** Emit a typed event */
  emit:         <E extends keyof ClientToServerEvents>(
    event:   E,
    ...args: Parameters<ClientToServerEvents[E]>
  ) => void;
  /** Subscribe to a typed event — returns unsubscribe fn */
  on:           <E extends keyof ServerToClientEvents>(
    event:    E,
    handler:  ServerToClientEvents[E]
  ) => () => void;
  /** Join a chat room */
  joinRoom:     (roomId: string) => void;
  /** Leave a chat room */
  leaveRoom:    (roomId: string) => void;
}

// ---------------------------------------------------------------------------
// Core hook
// ---------------------------------------------------------------------------

export function useSocket(options: UseSocketOptions = {}): UseSocketReturn {
  const {
    autoConnect    = true,
    autoDisconnect = false,
    onConnect,
    onDisconnect,
    onError,
    onSernAlert,
    onAnnouncement,
  } = options;

  const { data: session, status: authStatus } = useSession();
  const [status, setStatus]  = useState<SocketStatus>(
    isSocketConnected() ? "connected" : "disconnected"
  );
  const socketRef            = useRef<LabSocket | null>(null);
  const activeRoomsRef       = useRef<Set<string>>(new Set());

  // -------------------------------------------------------------------------
  // Connect
  // -------------------------------------------------------------------------

  const connect = useCallback(() => {
    if (!session?.user.memberId) return;
    if (isSocketConnected()) {
      setStatus("connected");
      return;
    }

    setStatus("connecting");

    try {
      const socket = connectSocket(session.user.memberId);
      socketRef.current = socket;

      socket.on("connect", () => {
        setStatus("connected");
        onConnect?.();

        // Re-join rooms after reconnect
        activeRoomsRef.current.forEach((roomId) => {
          socket.emit("chat:join", roomId);
        });

        // Request presence list
        socket.emit("presence:ping");
      });

      socket.on("disconnect", (reason) => {
        setStatus("disconnected");
        onDisconnect?.(reason);
      });

      socket.on("connect_error", (err) => {
        setStatus("error");
        onError?.(err);
      });

      // Global events
      if (onSernAlert) {
        socket.on("sern:alert", onSernAlert);
      }
      if (onAnnouncement) {
        socket.on("system:announcement", onAnnouncement);
      }

    } catch (err) {
      setStatus("error");
      onError?.(err instanceof Error ? err : new Error("Connection failed"));
    }
  }, [session, onConnect, onDisconnect, onError, onSernAlert, onAnnouncement]);

  // -------------------------------------------------------------------------
  // Disconnect
  // -------------------------------------------------------------------------

  const disconnect = useCallback(() => {
    disconnectSocket();
    socketRef.current = null;
    setStatus("disconnected");
    activeRoomsRef.current.clear();
  }, []);

  // -------------------------------------------------------------------------
  // Auto-connect when session is ready
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!autoConnect || authStatus !== "authenticated") return;
    connect();
    return () => {
      if (autoDisconnect) disconnect();
    };
  }, [autoConnect, autoDisconnect, authStatus, connect, disconnect]);

  // -------------------------------------------------------------------------
  // Typed emit
  // -------------------------------------------------------------------------

  const emit = useCallback(
    <E extends keyof ClientToServerEvents>(
      event:   E,
      ...args: Parameters<ClientToServerEvents[E]>
    ) => {
      const socket = socketRef.current ?? (isSocketConnected() ? getSocket() : null);
      if (!socket?.connected) {
        console.warn(`[useSocket] Cannot emit "${String(event)}" — not connected`);
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (socket.emit as any)(event, ...args);
    },
    []
  );

  // -------------------------------------------------------------------------
  // Typed on — returns unsubscribe function
  // -------------------------------------------------------------------------

  const on = useCallback(
    <E extends keyof ServerToClientEvents>(
      event:   E,
      handler: ServerToClientEvents[E]
    ): (() => void) => {
      const socket = socketRef.current ?? (isSocketConnected() ? getSocket() : null);
      if (!socket) {
        console.warn(`[useSocket] Cannot subscribe to "${String(event)}" — no socket`);
        return () => {};
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      socket.on(event as any, handler as any);
      return () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        socket.off(event as any, handler as any);
      };
    },
    []
  );

  // -------------------------------------------------------------------------
  // Room management
  // -------------------------------------------------------------------------

  const joinRoom = useCallback((roomId: string) => {
    activeRoomsRef.current.add(roomId);
    emit("chat:join", roomId);
  }, [emit]);

  const leaveRoom = useCallback((roomId: string) => {
    activeRoomsRef.current.delete(roomId);
    emit("chat:leave", roomId);
  }, [emit]);

  // -------------------------------------------------------------------------
  // Return
  // -------------------------------------------------------------------------

  return {
    status,
    isConnected: status === "connected",
    socket:      socketRef.current,
    connect,
    disconnect,
    emit,
    on,
    joinRoom,
    leaveRoom,
  };
}

// ---------------------------------------------------------------------------
// Specialized sub-hooks
// ---------------------------------------------------------------------------

/**
 * useChatSocket — subscribes to a specific chat room's events.
 */
export function useChatSocket(
  roomId: string,
  handlers: {
    onMessage?:       (msg: ChatMessagePayload) => void;
    onMessageDelete?: (msgId: string, roomId: string) => void;
    onTyping?:        (nickname: string, isTyping: boolean) => void;
  }
) {
  const { isConnected, joinRoom, leaveRoom, on } = useSocket();

  useEffect(() => {
    if (!isConnected || !roomId) return;
    joinRoom(roomId);

    const unsubs: (() => void)[] = [];

    if (handlers.onMessage) {
      unsubs.push(on("chat:message", (payload) => {
        if (payload.roomId === roomId) handlers.onMessage!(payload);
      }));
    }

    if (handlers.onMessageDelete) {
      unsubs.push(on("chat:message:delete", (msgId, rId) => {
        if (rId === roomId) handlers.onMessageDelete!(msgId, rId);
      }));
    }

    if (handlers.onTyping) {
      unsubs.push(on("chat:typing", (payload) => {
        if (payload.roomId === roomId) {
          handlers.onTyping!(payload.nickname, payload.isTyping);
        }
      }));
    }

    return () => {
      leaveRoom(roomId);
      unsubs.forEach((unsub) => unsub());
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, roomId]);

  return { isConnected };
}

/**
 * usePresence — tracks online Lab Members.
 */
export function usePresence(): {
  onlineMembers: LabMemberPresence[];
  onlineCount:   number;
  isConnected:   boolean;
} {
  const [onlineMembers, setOnlineMembers] = useState<LabMemberPresence[]>([]);
  const { isConnected, on, emit }         = useSocket();

  useEffect(() => {
    if (!isConnected) return;

    emit("presence:ping");

    const unsubs = [
      on("presence:list", (members) => setOnlineMembers(members)),
      on("presence:join",  (member) =>
        setOnlineMembers((prev) => [
          ...prev.filter((m) => m.memberId !== member.memberId),
          member,
        ])
      ),
      on("presence:leave", (memberId) =>
        setOnlineMembers((prev) => prev.filter((m) => m.memberId !== memberId))
      ),
    ];

    return () => unsubs.forEach((u) => u());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  return {
    onlineMembers,
    onlineCount:  onlineMembers.filter((m) => m.isOnline).length,
    isConnected,
  };
}

/**
 * useDMailSocket — subscribes to incoming D-Mail notifications.
 */
export function useDMailSocket(
  onReceived: (payload: DMailNotificationPayload) => void
): { isConnected: boolean } {
  const { isConnected, on } = useSocket();

  useEffect(() => {
    if (!isConnected) return;
    const unsub = on("dmail:received", onReceived);
    return unsub;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  return { isConnected };
}

/**
 * useWorldLineSocket — subscribes to world line shift events.
 */
export function useWorldLineSocket(
  onShift: (payload: WorldLineShiftPayload) => void
): { isConnected: boolean } {
  const { isConnected, on } = useSocket();

  useEffect(() => {
    if (!isConnected) return;
    const unsub = on("worldline:shift", onShift);
    return unsub;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  return { isConnected };
}

/**
 * useSernAlert — subscribes to SERN alert broadcasts.
 */
export function useSernAlert(
  onAlert: (payload: SernAlertPayload) => void
): { isConnected: boolean } {
  const { isConnected, on } = useSocket();

  useEffect(() => {
    if (!isConnected) return;
    const unsub = on("sern:alert", onAlert);
    return unsub;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  return { isConnected };
}

export default useSocket;
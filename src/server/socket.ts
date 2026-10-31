// =============================================================================
// src/server/socket.ts
// Socket.io Server — Future Gadget Lab Real-time Engine
// JWT auth middleware, typed event handlers, Redis pub/sub,
// rate limiting, presence tracking and divergence broadcasting.
// El Psy Kongroo.
// =============================================================================

import { createServer }       from "http";
import { Server }             from "socket.io";
import { getToken }           from "next-auth/jwt";
import type { IncomingMessage } from "http";

import { db }                 from "@/lib/db";
import {
  redis,
  redisPub,
  redisSub,
  rateLimit,
  publish,
  CacheKey,
  PubSubChannel,
  TTL,
  getDivergenceValue,
}                             from "@/lib/redis";
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  InterServerEvents,
  SocketData,
  ChatMessagePayload,
  DivergenceUpdatePayload,
  LabMemberPresence,
}                             from "@/lib/socket";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type LabServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// ---------------------------------------------------------------------------
// Bootstrap — creates HTTP + Socket.io server
// ---------------------------------------------------------------------------

export function createSocketServer(port = 3001): LabServer {
  const httpServer = createServer();

  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    path: "/socket.io",
    cors: {
      origin:      process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      methods:     ["GET", "POST"],
      credentials: true,
    },
    transports:           ["websocket", "polling"],
    pingTimeout:          20_000,
    pingInterval:         25_000,
    upgradeTimeout:       10_000,
    maxHttpBufferSize:    1e6, // 1 MB max message size
  });

  // -------------------------------------------------------------------------
  // Redis pub/sub adapter (for multi-instance deployments)
  // -------------------------------------------------------------------------
  setupRedisPubSub(io);

  // -------------------------------------------------------------------------
  // Auth middleware
  // -------------------------------------------------------------------------
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth["token"] as string | undefined;

      if (!token) {
        return next(new Error("AUTH_REQUIRED — No token provided"));
      }

      // Validate JWT via NextAuth
      const decoded = await getToken({
        req:    buildFakeRequest(token) as never,
        secret: process.env.NEXTAUTH_SECRET!,
      });

      if (!decoded?.memberId) {
        return next(new Error("AUTH_INVALID — Token does not contain Lab Member identity"));
      }

      // Attach lab member data to socket
      socket.data.memberId     = decoded.memberId as string;
      socket.data.nickname     = decoded.nickname  as string;
      socket.data.memberNumber = decoded.memberNumber as number;
      socket.data.role         = decoded.role as SocketData["role"];

      next();
    } catch (err) {
      console.error("[Socket] Auth middleware error:", err);
      next(new Error("AUTH_ERROR — Temporal authentication failure"));
    }
  });

  // -------------------------------------------------------------------------
  // Connection handler
  // -------------------------------------------------------------------------
  io.on("connection", async (socket) => {
    const { memberId, nickname, memberNumber, role } = socket.data;

    console.info(
      `[Socket] Member connected: #${memberNumber} ${nickname} (${socket.id})`
    );

    // Mark as online in DB + cache
    await setMemberOnline(memberId, true);
    await broadcastPresence(io, memberId, nickname, memberNumber, true);

    // -----------------------------------------------------------------------
    // Chat events
    // -----------------------------------------------------------------------

    socket.on("chat:join", (roomId: string) => {
      void socket.join(`room:${roomId}`);
      console.info(`[Socket] ${nickname} joined room: ${roomId}`);
    });

    socket.on("chat:leave", (roomId: string) => {
      void socket.leave(`room:${roomId}`);
    });

    socket.on("chat:send", async (payload) => {
      // Rate limit — 30 messages per minute
      const limit = await rateLimit(
        `chat:send:${memberId}`,
        30,
        60
      );

      if (!limit.allowed) {
        socket.emit("system:error", "Message rate limit reached. The timeline needs a moment.");
        return;
      }

      try {
        // Get current divergence snapshot
        const currentDivergence = await getDivergenceValue();

        // Persist message to DB
        const message = await db.chatMessage.create({
          data: {
            content:         payload.content,
            type:            payload.type ?? "TEXT",
            authorId:        memberId,
            roomId:          payload.roomId,
            replyToId:       payload.replyToId ?? null,
            divergenceAtSend: currentDivergence,
          },
          select: {
            id:              true,
            content:         true,
            type:            true,
            roomId:          true,
            replyToId:       true,
            divergenceAtSend: true,
            createdAt:       true,
            editedAt:        true,
            author: {
              select: {
                id:           true,
                memberNumber: true,
                nickname:     true,
                avatarUrl:    true,
              },
            },
          },
        });

        const outgoing: ChatMessagePayload = {
          id:               message.id,
          content:          message.content,
          type:             message.type as ChatMessagePayload["type"],
          roomId:           message.roomId,
          authorId:         message.author.id,
          authorNickname:   message.author.nickname,
          authorAvatar:     message.author.avatarUrl,
          authorNumber:     message.author.memberNumber,
          replyToId:        message.replyToId,
          divergenceAtSend: message.divergenceAtSend,
          createdAt:        message.createdAt.toISOString(),
          editedAt:         message.editedAt?.toISOString() ?? null,
        };

        // Broadcast to all clients in the room
        io.to(`room:${payload.roomId}`).emit("chat:message", outgoing);

        // Cache recent messages in Redis (last 50 per room)
        const historyKey = CacheKey.chatHistory(payload.roomId);
        await redis.lpush(historyKey, JSON.stringify(outgoing));
        await redis.ltrim(historyKey, 0, 49);
        await redis.expire(historyKey, TTL.DAY);

      } catch (err) {
        console.error("[Socket] chat:send error:", err);
        socket.emit("system:error", "Failed to transmit message — temporal interference.");
      }
    });

    socket.on("chat:delete", async (messageId: string, roomId: string) => {
      try {
        // Only allow author or admin to delete
        const message = await db.chatMessage.findUnique({
          where:  { id: messageId },
          select: { authorId: true },
        });

        if (!message) return;
        if (message.authorId !== memberId && role !== "ADMIN") {
          socket.emit("system:error", "You cannot delete this message.");
          return;
        }

        await db.chatMessage.update({
          where: { id: messageId },
          data:  { isDeleted: true },
        });

        io.to(`room:${roomId}`).emit("chat:message:delete", messageId, roomId);
      } catch (err) {
        console.error("[Socket] chat:delete error:", err);
      }
    });

    socket.on("chat:typing", (payload) => {
      // Broadcast to room except sender
      socket.to(`room:${payload.roomId}`).emit("chat:typing", {
        memberId: memberId,
        nickname: nickname,
        roomId:   payload.roomId,
        isTyping: payload.isTyping,
      });
    });

    // -----------------------------------------------------------------------
    // D-Mail events
    // -----------------------------------------------------------------------

    socket.on("dmail:send", async (dmailId: string) => {
      try {
        const dmail = await db.dMail.findUnique({
          where:  { id: dmailId },
          select: {
            id:              true,
            subject:         true,
            senderId:        true,
            recipientId:     true,
            worldLineId:     true,
            divergenceShift: true,
          },
        });

        if (!dmail || dmail.senderId !== memberId) return;

        if (dmail.recipientId) {
          await publish(PubSubChannel.dmail(dmail.recipientId), {
            dmailId:         dmail.id,
            subject:         dmail.subject,
            senderId:        memberId,
            senderNickname:  nickname,
            recipientId:     dmail.recipientId,
            worldLineId:     dmail.worldLineId,
            divergenceShift: dmail.divergenceShift,
            sentAt:          new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error("[Socket] dmail:send error:", err);
      }
    });

    socket.on("dmail:recall", async (dmailId: string) => {
      try {
        const dmail = await db.dMail.findUnique({
          where:  { id: dmailId },
          select: { senderId: true, status: true },
        });

        if (!dmail || dmail.senderId !== memberId) return;
        if (dmail.status !== "SENT") {
          socket.emit("system:error", "Only SENT D-Mails can be recalled.");
          return;
        }

        await db.dMail.update({
          where: { id: dmailId },
          data:  { status: "RECALLED" },
        });

        socket.emit("dmail:recalled", dmailId);

        // Announce world line stabilization
        io.emit("system:announcement",
          `${nickname} recalled a D-Mail. The world line has stabilized.`
        );
      } catch (err) {
        console.error("[Socket] dmail:recall error:", err);
      }
    });

    // -----------------------------------------------------------------------
    // Presence ping
    // -----------------------------------------------------------------------

    socket.on("presence:ping", async () => {
      // Send current online members list to this socket
      const onlineList = await getOnlineMembers();
      socket.emit("presence:list", onlineList);
    });

    // -----------------------------------------------------------------------
    // Disconnect
    // -----------------------------------------------------------------------

    socket.on("disconnect", async (reason) => {
      console.info(
        `[Socket] Member disconnected: #${memberNumber} ${nickname} — reason: ${reason}`
      );

      // Small delay before marking offline (handles page refreshes)
      setTimeout(async () => {
        // Check if member has any other active sockets
        const sockets = await io.fetchSockets();
        const stillOnline = sockets.some(
          (s) => s.data.memberId === memberId && s.id !== socket.id
        );

        if (!stillOnline) {
          await setMemberOnline(memberId, false);
          await broadcastPresence(io, memberId, nickname, memberNumber, false);
        }
      }, 3_000);
    });
  });

  // -------------------------------------------------------------------------
  // Start listening
  // -------------------------------------------------------------------------
  httpServer.listen(port, () => {
    console.info(
      `[Socket] Future Gadget Lab server online — port ${port} — El Psy Kongroo`
    );
  });

  return io;
}

// ---------------------------------------------------------------------------
// Redis pub/sub — propagate events across multiple server instances
// ---------------------------------------------------------------------------

function setupRedisPubSub(io: LabServer): void {
  // Subscribe to divergence updates from API routes
  void redisSub.subscribe(
    PubSubChannel.divergence(),
    PubSubChannel.sernAlert(),
    PubSubChannel.announcement(),
  );

  redisSub.on("message", (channel: string, raw: string) => {
    try {
      const payload = JSON.parse(raw) as Record<string, unknown>;

      if (channel === PubSubChannel.divergence()) {
        io.emit("divergence:update", payload as unknown as DivergenceUpdatePayload);
      }

      if (channel === PubSubChannel.sernAlert()) {
        io.emit("sern:alert", payload as unknown as Parameters<ServerToClientEvents["sern:alert"]>[0]);
      }

      if (channel === PubSubChannel.announcement()) {
        io.emit("system:announcement", String(payload["message"] ?? ""));
      }

    } catch (err) {
      console.error("[Socket] pub/sub message parse error:", err);
    }
  });

  // Subscribe to per-member D-Mail channels dynamically
  // We use a pattern subscription for `channel:dmail:*`
  void redisSub.psubscribe("channel:dmail:*");

  redisSub.on("pmessage", (_pattern: string, channel: string, raw: string) => {
    try {
      const recipientId = channel.split(":")[2];
      if (!recipientId) return;

      const payload = JSON.parse(raw) as Parameters<ServerToClientEvents["dmail:received"]>[0];
      io.emit("dmail:received", payload);
    } catch (err) {
      console.error("[Socket] dmail pmessage error:", err);
    }
  });
}

// ---------------------------------------------------------------------------
// Presence helpers
// ---------------------------------------------------------------------------

async function setMemberOnline(memberId: string, isOnline: boolean): Promise<void> {
  try {
    await db.labMember.update({
      where: { id: memberId },
      data:  { isOnline, lastSeenAt: new Date() },
    });

    // Update online members set in Redis
    if (isOnline) {
      await redis.sadd(CacheKey.onlineMembers(), memberId);
    } else {
      await redis.srem(CacheKey.onlineMembers(), memberId);
    }
  } catch (err) {
    console.error("[Socket] setMemberOnline error:", err);
  }
}

async function broadcastPresence(
  io:           LabServer,
  memberId:     string,
  nickname:     string,
  memberNumber: number,
  isOnline:     boolean,
): Promise<void> {
  try {
    const member = await db.labMember.findUnique({
      where:  { id: memberId },
      select: { avatarUrl: true, lastSeenAt: true },
    });

    const presence: LabMemberPresence = {
      memberId,
      nickname,
      avatarUrl:    member?.avatarUrl ?? null,
      memberNumber,
      isOnline,
      lastSeenAt:   member?.lastSeenAt?.toISOString() ?? null,
    };

    if (isOnline) {
      io.emit("presence:join", presence);
    } else {
      io.emit("presence:leave", memberId);
    }
  } catch (err) {
    console.error("[Socket] broadcastPresence error:", err);
  }
}

async function getOnlineMembers(): Promise<LabMemberPresence[]> {
  try {
    const memberIds = await redis.smembers(CacheKey.onlineMembers());
    if (memberIds.length === 0) return [];

    const members = await db.labMember.findMany({
      where:  { id: { in: memberIds } },
      select: {
        id:           true,
        nickname:     true,
        avatarUrl:    true,
        memberNumber: true,
        isOnline:     true,
        lastSeenAt:   true,
      },
    });

    return members.map((m) => ({
      memberId:     m.id,
      nickname:     m.nickname,
      avatarUrl:    m.avatarUrl,
      memberNumber: m.memberNumber,
      isOnline:     m.isOnline,
      lastSeenAt:   m.lastSeenAt?.toISOString() ?? null,
    }));
  } catch (err) {
    console.error("[Socket] getOnlineMembers error:", err);
    return [];
  }
}

// ---------------------------------------------------------------------------
// NextAuth JWT helper — builds a fake IncomingMessage for getToken()
// ---------------------------------------------------------------------------

function buildFakeRequest(token: string): IncomingMessage {
  const req = Object.create(null) as IncomingMessage;
  req.headers = {
    cookie: `next-auth.session-token=${token}`,
    authorization: `Bearer ${token}`,
  };
  return req;
}
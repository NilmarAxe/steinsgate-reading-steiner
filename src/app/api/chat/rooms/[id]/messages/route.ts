// =============================================================================
// src/app/api/chat/rooms/[id]/messages/route.ts
// Chat Messages — GET paginated history + POST send message
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import { redis, CacheKey, TTL }      from "@/lib/redis";
import { getDivergenceValue }        from "@/lib/redis";
import { PAGINATION }                from "@/constants";
import { paginatedResponse }         from "@/lib/utils";
import type { ApiResponse, PaginatedResponse, ChatMessage } from "@/types";

// ---------------------------------------------------------------------------
// Query schema
// ---------------------------------------------------------------------------

const querySchema = z.object({
  page:     z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(PAGINATION.DEFAULT_PAGE_SIZE),
  before:   z.string().datetime().optional(),
});

const sendSchema = z.object({
  content:   z.string().min(1).max(2000),
  type:      z.enum(["TEXT", "SYSTEM", "DMAIL", "DIVERGENCE", "ALERT"]).default("TEXT"),
  replyToId: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

const messageSelect = {
  id:               true,
  content:          true,
  type:             true,
  isDeleted:        true,
  divergenceAtSend: true,
  roomId:           true,
  replyToId:        true,
  createdAt:        true,
  editedAt:         true,
  author: {
    select: {
      id:           true,
      memberNumber: true,
      nickname:     true,
      title:        true,
      avatarUrl:    true,
      isOnline:     true,
      role:         true,
    },
  },
} as const;

// ---------------------------------------------------------------------------
// GET /api/chat/rooms/[id]/messages
// ---------------------------------------------------------------------------

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    await requireSession();

    const { id: roomId } = params;
    const { searchParams } = req.nextUrl;

    const parsed = querySchema.safeParse({
      page:     searchParams.get("page")     ?? 1,
      pageSize: searchParams.get("pageSize") ?? PAGINATION.DEFAULT_PAGE_SIZE,
      before:   searchParams.get("before")   ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { page, pageSize, before } = parsed.data;

    // Verify room exists
    const room = await db.chatRoom.findUnique({
      where:  { id: roomId },
      select: { id: true, isPrivate: true },
    });

    if (!room) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Chat room not found" },
        { status: 404 }
      );
    }

    // Try Redis cache for first page
    if (page === 1 && !before) {
      const cached = await redis.lrange(CacheKey.chatHistory(roomId), 0, pageSize - 1);
      if (cached.length > 0) {
        const messages = cached
          .map((raw) => { try { return JSON.parse(raw) as ChatMessage; } catch { return null; } })
          .filter(Boolean) as ChatMessage[];
        return NextResponse.json<ApiResponse<PaginatedResponse<ChatMessage>>>({
          success: true,
          data:    paginatedResponse(messages, messages.length, 1, pageSize),
        });
      }
    }

    // DB fallback
    const where = {
      roomId,
      isDeleted: false,
      ...(before && { createdAt: { lt: new Date(before) } }),
    };

    const [messages, total] = await db.$transaction([
      db.chatMessage.findMany({
        where,
        select:  messageSelect,
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * pageSize,
        take:    pageSize,
      }),
      db.chatMessage.count({ where }),
    ]);

    const formatted = messages.map((m) => ({
      id:               m.id,
      content:          m.isDeleted ? "[message deleted]" : m.content,
      type:             m.isDeleted ? "SYSTEM" : m.type,
      isDeleted:        m.isDeleted,
      divergenceAtSend: m.divergenceAtSend,
      roomId:           m.roomId,
      replyToId:        m.replyToId,
      replyTo:          null,
      createdAt:        m.createdAt.toISOString(),
      editedAt:         m.editedAt?.toISOString() ?? null,
      authorId:         m.author.id,
      authorNickname:   m.author.nickname,
      authorNumber:     m.author.memberNumber,
      author:           m.author,
    })) as ChatMessage[];

    // Seed Redis cache
    if (page === 1 && !before && formatted.length > 0) {
      const pipeline = redis.pipeline();
      const chronological = [...formatted].reverse();
      for (const msg of chronological) {
        pipeline.rpush(CacheKey.chatHistory(roomId), JSON.stringify(msg));
      }
      pipeline.ltrim(CacheKey.chatHistory(roomId), -50, -1);
      pipeline.expire(CacheKey.chatHistory(roomId), TTL.DAY);
      await pipeline.exec();
    }

    return NextResponse.json<ApiResponse<PaginatedResponse<ChatMessage>>>({
      success: true,
      data:    paginatedResponse(formatted, total, page, pageSize),
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[Chat Messages GET]", err);
    return NextResponse.json<ApiResponse>({ success: false, error: "Failed to retrieve messages" }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// POST /api/chat/rooms/[id]/messages
// ---------------------------------------------------------------------------

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    const session  = await requireSession();
    const memberId = session.user.memberId;
    const { id: roomId } = params;

    const body   = await req.json() as unknown;
    const parsed = sendSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid message data" },
        { status: 400 }
      );
    }

    const { content, type, replyToId } = parsed.data;

    // Verify room exists
    const room = await db.chatRoom.findUnique({
      where:  { id: roomId },
      select: { id: true },
    });

    if (!room) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Chat room not found" },
        { status: 404 }
      );
    }

    // Get current divergence
    const divergenceAtSend = await getDivergenceValue().catch(() => 0);

    // Create message
    const message = await db.chatMessage.create({
      data: {
        content,
        type,
        divergenceAtSend,
        roomId,
        authorId:  memberId,
        replyToId: replyToId ?? null,
      },
      select: messageSelect,
    });

    const formatted = {
      id:               message.id,
      content:          message.content,
      type:             message.type,
      isDeleted:        message.isDeleted,
      divergenceAtSend: message.divergenceAtSend,
      roomId:           message.roomId,
      replyToId:        message.replyToId,
      replyTo:          null,
      createdAt:        message.createdAt.toISOString(),
      editedAt:         message.editedAt?.toISOString() ?? null,
      authorId:         message.author.id,
      authorNickname:   message.author.nickname,
      authorNumber:     message.author.memberNumber,
      author:           message.author,
    } as ChatMessage;

    // Add to Redis cache
    await redis.rpush(CacheKey.chatHistory(roomId), JSON.stringify(formatted));
    await redis.ltrim(CacheKey.chatHistory(roomId), -50, -1);

    return NextResponse.json<ApiResponse<ChatMessage>>(
      { success: true, data: formatted },
      { status: 201 }
    );

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[Chat Messages POST]", err);
    return NextResponse.json<ApiResponse>({ success: false, error: "Failed to send message" }, { status: 500 });
  }
}
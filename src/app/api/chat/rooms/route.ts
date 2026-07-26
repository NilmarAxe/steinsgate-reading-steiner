// =============================================================================
// src/app/api/chat/rooms/route.ts
// Chat Rooms API — GET (list) and POST (create)
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession, requireAdmin } from "@/lib/auth";
import { getOrSet, invalidate, TTL } from "@/lib/redis";
import type { ApiResponse, ChatRoom } from "@/types";

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

const roomSelect = {
  id:          true,
  name:        true,
  description: true,
  isPrivate:   true,
  isSystem:    true,
  createdAt:   true,
  updatedAt:   true,
} as const;

// ---------------------------------------------------------------------------
// GET /api/chat/rooms
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  try {
    await requireSession();

    const cacheKey = "chat:rooms:all";

    const rooms = await getOrSet<ChatRoom[]>(
      cacheKey,
      async () => {
        const rows = await db.chatRoom.findMany({
          where:   { isPrivate: false },
          select:  roomSelect,
          orderBy: { createdAt: "asc" },
        });

        return rows.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        })) as ChatRoom[];
      },
      { ttl: TTL.LONG } // Rooms rarely change
    );

    return NextResponse.json<ApiResponse<ChatRoom[]>>({
      success: true,
      data:    rooms,
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[Chat Rooms GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve chat rooms" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/chat/rooms
// Create a new chat room. Admin only.
// ---------------------------------------------------------------------------

const createRoomSchema = z.object({
  name:        z.string().min(2).max(50).regex(
    /^[a-z0-9-]+$/,
    "Room name must be lowercase letters, numbers and hyphens only"
  ),
  description: z.string().max(200).optional(),
  isPrivate:   z.boolean().default(false),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireAdmin();

    const body   = await req.json() as unknown;
    const parsed = createRoomSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid room data" },
        { status: 400 }
      );
    }

    const { name, description, isPrivate } = parsed.data;

    // Check name uniqueness
    const existing = await db.chatRoom.findUnique({
      where:  { name },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: `Chat room "#${name}" already exists` },
        { status: 409 }
      );
    }

    const room = await db.chatRoom.create({
      data: {
        name,
        description: description ?? null,
        isPrivate,
        isSystem:    false,
      },
      select: roomSelect,
    });

    // Invalidate rooms cache
    await invalidate("chat:rooms:all");

    const result: ChatRoom = {
      ...room,
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
    };

    return NextResponse.json<ApiResponse<ChatRoom>>(
      { success: true, data: result },
      { status: 201 }
    );

  } catch (err) {
    if (err instanceof Error) {
      if (err.message.includes("Unauthorized")) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
      if (err.message.includes("Forbidden")) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Forbidden — Only the Mad Scientist can create rooms" },
          { status: 403 }
        );
      }
    }
    console.error("[Chat Rooms POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to create chat room" },
      { status: 500 }
    );
  }
}
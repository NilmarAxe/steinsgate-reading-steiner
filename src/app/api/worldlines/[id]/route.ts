// =============================================================================
// src/app/api/worldlines/[id]/route.ts
// World Line by ID — GET (detail) and PATCH (update state)
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession, requireAdmin } from "@/lib/auth";
import {
  getOrSet,
  invalidate,
  publish,
  CacheKey,
  PubSubChannel,
  TTL,
}                                    from "@/lib/redis";
import { getDivergenceColor }        from "@/constants";
import type { ApiResponse, WorldLine } from "@/types";

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

const worldLineSelect = {
  id:               true,
  name:             true,
  divergenceValue:  true,
  state:            true,
  description:      true,
  color:            true,
  parentWorldLineId:true,
  triggerDMailId:   true,
  dMailCount:       true,
  memberCount:      true,
  createdAt:        true,
  updatedAt:        true,
  collapsedAt:      true,
} as const;

// ---------------------------------------------------------------------------
// GET /api/worldlines/[id]
// ---------------------------------------------------------------------------

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    await requireSession();
    const { id } = params;

    const worldLine = await getOrSet<WorldLine>(
      CacheKey.worldLine(id),
      async () => {
        const wl = await db.worldLine.findUnique({
          where:  { id },
          select: worldLineSelect,
        });

        if (!wl) throw new Error("NOT_FOUND");

        return {
          ...wl,
          createdAt:   wl.createdAt.toISOString(),
          updatedAt:   wl.updatedAt.toISOString(),
          collapsedAt: wl.collapsedAt?.toISOString() ?? null,
        } as WorldLine;
      },
      { ttl: TTL.LONG }
    );

    return NextResponse.json<ApiResponse<WorldLine>>({
      success: true,
      data:    worldLine,
    });

  } catch (err) {
    if (err instanceof Error) {
      if (err.message.includes("Unauthorized")) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
      if (err.message === "NOT_FOUND") {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "World line not found — it may have been collapsed" },
          { status: 404 }
        );
      }
    }
    console.error("[WorldLine/:id GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve world line" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// PATCH /api/worldlines/[id]
// Update world line state or metadata. Admin only.
// ---------------------------------------------------------------------------

const patchSchema = z.object({
  name:        z.string().min(2).max(80).optional(),
  description: z.string().max(500).optional(),
  color:       z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid hex color")
    .optional(),
  state: z
    .enum(["ACTIVE", "DIVERGED", "COLLAPSED", "CONVERGENT", "STEINS_GATE"])
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    await requireAdmin();
    const { id } = params;

    const body   = await req.json() as unknown;
    const parsed = patchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid update data" },
        { status: 400 }
      );
    }

    const { name, description, color, state } = parsed.data;

    // Fetch current state
    const existing = await db.worldLine.findUnique({
      where:  { id },
      select: { id: true, state: true, divergenceValue: true },
    });

    if (!existing) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "World line not found" },
        { status: 404 }
      );
    }

    // Cannot un-collapse a collapsed world line
    if (existing.state === "COLLAPSED" && state && state !== "COLLAPSED") {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   "Cannot restore a collapsed world line — the timeline is gone.",
        },
        { status: 422 }
      );
    }

    const isCollapsing = state === "COLLAPSED" && existing.state !== "COLLAPSED";

    const updated = await db.worldLine.update({
      where: { id },
      data: {
        ...(name        !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(color       !== undefined && { color }),
        ...(state       !== undefined && { state }),
        // Auto-set color from divergence if not provided
        ...(!color && state === "STEINS_GATE" && {
          color: getDivergenceColor(existing.divergenceValue),
        }),
        // Set collapsedAt timestamp when collapsing
        ...(isCollapsing && { collapsedAt: new Date() }),
      },
      select: worldLineSelect,
    });

    // Broadcast world line update
    if (state) {
      await publish(PubSubChannel.divergence(), {
        previous:  existing.divergenceValue,
        current:   existing.divergenceValue,
        delta:     0,
        timestamp: new Date().toISOString(),
      });

      // Special SERN alert for Steins;Gate detection
      if (state === "STEINS_GATE") {
        await publish(PubSubChannel.sernAlert(), {
          level:     "OPERATION_URD" as const,
          message:   `Steins;Gate world line confirmed at ${existing.divergenceValue.toFixed(6)}%`,
          timestamp: new Date().toISOString(),
        });
      }
    }

    // Invalidate caches
    await invalidate(
      CacheKey.worldLine(id),
      CacheKey.allWorldLines()
    );

    const result: WorldLine = {
      ...updated,
      createdAt:   updated.createdAt.toISOString(),
      updatedAt:   updated.updatedAt.toISOString(),
      collapsedAt: updated.collapsedAt?.toISOString() ?? null,
    };

    return NextResponse.json<ApiResponse<WorldLine>>({
      success: true,
      message: isCollapsing
        ? `World line "${updated.name}" collapsed. Timeline erased.`
        : `World line "${updated.name}" updated.`,
      data: result,
    });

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
          { success: false, error: "Forbidden — Only the Mad Scientist can alter world lines" },
          { status: 403 }
        );
      }
    }
    console.error("[WorldLine/:id PATCH]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to update world line — temporal paradox" },
      { status: 500 }
    );
  }
}
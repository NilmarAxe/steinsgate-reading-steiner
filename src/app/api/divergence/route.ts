// =============================================================================
// src/app/api/divergence/route.ts
// Divergence API — GET current value + POST manual shift (admin only)
// The live divergence value is stored in Redis and broadcast via pub/sub.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { requireSession, requireAdmin } from "@/lib/auth";
import {
  getDivergenceValue,
  shiftDivergence,
  redis,
  CacheKey,
}                                    from "@/lib/redis";
import { DIVERGENCE }                from "@/constants";
import type { ApiResponse }          from "@/types";

// ---------------------------------------------------------------------------
// GET /api/divergence
// Returns the current live divergence value.
// Public to authenticated Lab Members.
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  try {
    await requireSession();

    const value   = await getDivergenceValue();
    const history = await redis.lrange(
      `${CacheKey.divergenceMeter()}:history`,
      0,
      9
    );

    return NextResponse.json<ApiResponse<{
      value:     number;
      formatted: string;
      history:   { value: number; timestamp: string }[];
    }>>({
      success: true,
      data: {
        value,
        formatted: value.toFixed(DIVERGENCE.PRECISION),
        history:   history.map((h) => JSON.parse(h) as { value: number; timestamp: string }),
      },
    }, {
      headers: {
        // Short cache — divergence changes frequently
        "Cache-Control": "public, max-age=5, stale-while-revalidate=10",
      },
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[Divergence GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to read divergence meter" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/divergence
// Manually shift the divergence value. Admin only.
// ---------------------------------------------------------------------------

const shiftSchema = z.object({
  delta: z
    .number()
    .min(-DIVERGENCE.MAX, "Delta too large (negative)")
    .max( DIVERGENCE.MAX, "Delta too large (positive)")
    .refine((d) => d !== 0, { message: "Delta cannot be zero" }),
  reason: z.string().max(200).optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireAdmin();

    const body   = await req.json() as unknown;
    const parsed = shiftSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid shift data" },
        { status: 400 }
      );
    }

    const { delta, reason } = parsed.data;

    const previous  = await getDivergenceValue();
    const newValue  = await shiftDivergence(delta);

    // Store in history (last 50 shifts)
    const historyKey = `${CacheKey.divergenceMeter()}:history`;
    await redis.lpush(
      historyKey,
      JSON.stringify({
        value:     newValue,
        delta,
        previous,
        reason:    reason ?? "Admin manual shift",
        timestamp: new Date().toISOString(),
      })
    );
    await redis.ltrim(historyKey, 0, 49);

    return NextResponse.json<ApiResponse<{
      previous:  number;
      current:   number;
      delta:     number;
      formatted: string;
    }>>({
      success: true,
      message: `Divergence shifted from ${previous.toFixed(6)} to ${newValue.toFixed(6)}%`,
      data: {
        previous,
        current:   newValue,
        delta,
        formatted: newValue.toFixed(DIVERGENCE.PRECISION),
      },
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
          { success: false, error: "Forbidden — Only the Mad Scientist can manually shift the divergence" },
          { status: 403 }
        );
      }
    }
    console.error("[Divergence POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to shift divergence — temporal paradox" },
      { status: 500 }
    );
  }
}
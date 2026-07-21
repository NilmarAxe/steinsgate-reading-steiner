// =============================================================================
// src/app/api/members/[id]/achievements/route.ts
// Lab Member Achievements — GET (list) and POST (unlock)
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import { getOrSet, invalidate, TTL } from "@/lib/redis";
import type { ApiResponse, MemberAchievement } from "@/types";

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

const achievementSelect = {
  id:         true,
  unlockedAt: true,
  memberId:   true,
  achievement: {
    select: {
      id:          true,
      key:         true,
      title:       true,
      description: true,
      category:    true,
      icon:        true,
      points:      true,
      isSecret:    true,
      isLegacy:    true,
    },
  },
} as const;

// ---------------------------------------------------------------------------
// GET /api/members/[id]/achievements
// ---------------------------------------------------------------------------

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    await requireSession();

    const { id } = params;

    const cacheKey = `achievements:member:${id}`;

    const achievements = await getOrSet<MemberAchievement[]>(
      cacheKey,
      async () => {
        const rows = await db.memberAchievement.findMany({
          where:   { memberId: id },
          select:  achievementSelect,
          orderBy: { unlockedAt: "desc" },
        });

        return rows.map((r) => ({
          ...r,
          unlockedAt: r.unlockedAt.toISOString(),
        })) as MemberAchievement[];
      },
      { ttl: TTL.MEDIUM }
    );

    return NextResponse.json<ApiResponse<MemberAchievement[]>>({
      success: true,
      data:    achievements,
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[Achievements GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve achievements" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/members/[id]/achievements
// Unlock an achievement for a Lab Member.
// Can only be called server-side or by ADMIN.
// ---------------------------------------------------------------------------

const unlockSchema = z.object({
  achievementKey: z.string().min(1).max(100),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id }  = params;

    // Only the server (via internal calls) or ADMIN can unlock achievements
    if (session.user.role !== "ADMIN" && session.user.memberId !== id) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const body   = await req.json() as unknown;
    const parsed = unlockSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid achievement key" },
        { status: 400 }
      );
    }

    const { achievementKey } = parsed.data;

    // Find achievement by key
    const achievement = await db.achievement.findUnique({
      where:  { key: achievementKey },
      select: { id: true, title: true, points: true },
    });

    if (!achievement) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: `Achievement "${achievementKey}" not found` },
        { status: 404 }
      );
    }

    // Check if already unlocked
    const existing = await db.memberAchievement.findUnique({
      where: {
        memberId_achievementId: {
          memberId:      id,
          achievementId: achievement.id,
        },
      },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Achievement already unlocked in this timeline" },
        { status: 409 }
      );
    }

    // Unlock + add XP in transaction
    const [unlocked] = await db.$transaction([
      db.memberAchievement.create({
        data: {
          memberId:      id,
          achievementId: achievement.id,
        },
        select: achievementSelect,
      }),
      db.labMember.update({
        where: { id },
        data:  { divergenceExperience: { increment: achievement.points } },
      }),
    ]);

    // Invalidate cache
    await invalidate(`achievements:member:${id}`);

    // Create notification
    await db.notification.create({
      data: {
        title:    `Achievement Unlocked: ${achievement.title}`,
        message:  `You earned ${achievement.points} XP. El Psy Kongroo.`,
        type:     "SYSTEM",
        memberId: id,
      },
    });

    return NextResponse.json<ApiResponse<MemberAchievement>>(
      {
        success: true,
        message: `Achievement "${achievement.title}" unlocked! +${achievement.points} XP`,
        data: {
          ...unlocked,
          unlockedAt: new Date().toISOString(),
        } as MemberAchievement,
      },
      { status: 201 }
    );

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[Achievements POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to unlock achievement" },
      { status: 500 }
    );
  }
}
// =============================================================================
// src/app/api/members/[id]/route.ts
// Lab Member by ID — GET (profile) and PATCH (update)
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import {
  getOrSet,
  invalidate,
  CacheKey,
  TTL,
}                                    from "@/lib/redis";
import { REGEX }                     from "@/constants";
import type { ApiResponse, LabMemberProfile } from "@/types";

// ---------------------------------------------------------------------------
// Shared select — full profile
// ---------------------------------------------------------------------------

const profileSelect = {
  id:                   true,
  userId:               true,
  memberNumber:         true,
  nickname:             true,
  title:                true,
  bio:                  true,
  catchphrase:          true,
  avatarUrl:            true,
  role:                 true,
  divergenceExperience: true,
  dMailsSent:           true,
  dMailsReceived:       true,
  worldLinesVisited:    true,
  readingSteinerCount:  true,
  isOnline:             true,
  lastSeenAt:           true,
  joinedAt:             true,
} as const;

// ---------------------------------------------------------------------------
// GET /api/members/[id]
// ---------------------------------------------------------------------------

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    await requireSession();

    const { id } = params;

    const member = await getOrSet<LabMemberProfile>(
      CacheKey.labMember(id),
      async () => {
        const m = await db.labMember.findUnique({
          where:  { id },
          select: profileSelect,
        });

        if (!m) throw new Error("NOT_FOUND");

        return {
          ...m,
          lastSeenAt: m.lastSeenAt?.toISOString() ?? null,
          joinedAt:   m.joinedAt.toISOString(),
        } as LabMemberProfile;
      },
      { ttl: TTL.MEDIUM }
    );

    return NextResponse.json<ApiResponse<LabMemberProfile>>({
      success: true,
      data:    member,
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
          { success: false, error: "Lab Member not found in this timeline" },
          { status: 404 }
        );
      }
    }
    console.error("[Members/:id GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve Lab Member" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// PATCH /api/members/[id]
// Only the authenticated member can update their own profile.
// ---------------------------------------------------------------------------

const updateSchema = z.object({
  nickname:    z
    .string()
    .min(3)
    .max(32)
    .regex(REGEX.NICKNAME, "Nickname contains invalid characters")
    .optional(),
  title:       z.string().min(2).max(60).optional(),
  bio:         z.string().max(300).optional(),
  catchphrase: z.string().max(80).optional(),
  avatarUrl:   z.string().url("Invalid avatar URL").max(500).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id }  = params;

    // Only allow updating own profile (unless admin)
    if (session.user.memberId !== id && session.user.role !== "ADMIN") {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Forbidden — You can only edit your own Lab Member profile" },
        { status: 403 }
      );
    }

    const body   = await req.json() as unknown;
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid update data" },
        { status: 400 }
      );
    }

    const { nickname, title, bio, catchphrase, avatarUrl } = parsed.data;

    // Check nickname uniqueness if changing
    if (nickname) {
      const existing = await db.labMember.findFirst({
        where: {
          nickname,
          id: { not: id },
        },
        select: { id: true },
      });

      if (existing) {
        return NextResponse.json<ApiResponse>(
          {
            success: false,
            error:   `Nickname "${nickname}" is already taken in this timeline.`,
          },
          { status: 409 }
        );
      }
    }

    // Update profile
    const updated = await db.labMember.update({
      where:  { id },
      data: {
        ...(nickname    !== undefined && { nickname }),
        ...(title       !== undefined && { title }),
        ...(bio         !== undefined && { bio }),
        ...(catchphrase !== undefined && { catchphrase }),
        ...(avatarUrl   !== undefined && { avatarUrl }),
      },
      select: profileSelect,
    });

    // Invalidate cache
    await invalidate(
      CacheKey.labMember(id),
      CacheKey.labMemberByNick(updated.nickname)
    );

    const profile: LabMemberProfile = {
      ...updated,
      lastSeenAt: updated.lastSeenAt?.toISOString() ?? null,
      joinedAt:   updated.joinedAt.toISOString(),
    };

    return NextResponse.json<ApiResponse<LabMemberProfile>>({
      success: true,
      message: "Lab Member profile updated. El Psy Kongroo.",
      data:    profile,
    });

  } catch (err) {
    if (err instanceof Error) {
      if (err.message.includes("Unauthorized")) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
    }
    console.error("[Members/:id PATCH]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to update Lab Member profile" },
      { status: 500 }
    );
  }
}
// =============================================================================
// src/app/api/members/me/stats/route.ts
// My Stats — Dashboard statistics for the authenticated Lab Member.
// Used by the Lab Dashboard stats grid.
// El Psy Kongroo.
// =============================================================================

import { NextResponse }   from "next/server";

import { db }             from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { getOrSet, redis, CacheKey, TTL } from "@/lib/redis";
import type { ApiResponse } from "@/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DashboardStats {
  dMailsSent:        number;
  dMailsReceived:    number;
  worldLinesVisited: number;
  divergenceXp:      number;
  onlineMembers:     number;
  totalDMails:       number;
  achievementCount:  number;
  readingSteinerCount: number;
}

// ---------------------------------------------------------------------------
// GET /api/members/me/stats
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  try {
    const session  = await requireSession();
    const memberId = session.user.memberId;

    const cacheKey = `stats:member:${memberId}`;

    const stats = await getOrSet<DashboardStats>(
      cacheKey,
      async () => {
        // Fetch member stats + online count + achievement count in parallel
        const [member, onlineCount, achievementCount, totalDMails] =
          await Promise.all([
            db.labMember.findUnique({
              where:  { id: memberId },
              select: {
                dMailsSent:           true,
                dMailsReceived:       true,
                worldLinesVisited:    true,
                divergenceExperience: true,
                readingSteinerCount:  true,
              },
            }),

            // Online members from Redis SET (faster than DB query)
            redis.scard(CacheKey.onlineMembers()).catch(() => 0),

            // Achievement count
            db.memberAchievement.count({ where: { memberId } }),

            // Total D-Mails in the system (for Lab context)
            db.dMail.count(),
          ]);

        if (!member) throw new Error("NOT_FOUND");

        return {
          dMailsSent:          member.dMailsSent,
          dMailsReceived:      member.dMailsReceived,
          worldLinesVisited:   member.worldLinesVisited,
          divergenceXp:        member.divergenceExperience,
          onlineMembers:       onlineCount,
          totalDMails,
          achievementCount,
          readingSteinerCount: member.readingSteinerCount,
        };
      },
      { ttl: TTL.SHORT } // 60s — stats change frequently
    );

    return NextResponse.json<ApiResponse<DashboardStats>>({
      success: true,
      data:    stats,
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
          { success: false, error: "Lab Member profile not found" },
          { status: 404 }
        );
      }
    }
    console.error("[Me/Stats GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve Lab Member stats" },
      { status: 500 }
    );
  }
}
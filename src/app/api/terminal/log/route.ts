// =============================================================================
// src/app/api/terminal/log/route.ts
// SERN Terminal Audit Log — POST
// Records terminal commands for audit trail, easter egg tracking
// and SERN surveillance simulation.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import { rateLimit }                 from "@/lib/redis";
import type { ApiResponse }          from "@/types";

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const logSchema = z.object({
  command:   z.string().min(1).max(500),
  isSuccess: z.boolean().default(true),
  output:    z.string().max(2000).optional(),
});

// ---------------------------------------------------------------------------
// Easter egg command detector
// ---------------------------------------------------------------------------

const EASTER_EGG_COMMANDS = new Set([
  "access sern",
  "sudo make time-machine",
  "ping ibm5100",
  "decrypt",
]);

// Achievement keys triggered by terminal commands
const COMMAND_ACHIEVEMENTS: Record<string, string> = {
  "access sern":          "SERN_TERMINAL_UNLOCKED",
  "sudo make time-machine": "SERN_TERMINAL_UNLOCKED",
};

// ---------------------------------------------------------------------------
// POST /api/terminal/log
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const session  = await requireSession();
    const memberId = session.user.memberId;

    // Rate limit — 60 commands per minute
    const limit = await rateLimit(`terminal:${memberId}`, 60, 60);
    if (!limit.allowed) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Terminal rate limit reached. SERN has detected unusual activity." },
        { status: 429 }
      );
    }

    const body   = await req.json() as unknown;
    const parsed = logSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid log data" },
        { status: 400 }
      );
    }

    const { command, isSuccess, output } = parsed.data;

    // Extract IP and user agent
    const ip = (
      req.headers.get("x-forwarded-for") ??
      req.headers.get("x-real-ip")       ??
      "unknown"
    ).split(",")[0]!.trim();

    const userAgent = req.headers.get("user-agent") ?? undefined;

    // Log to DB
    await db.terminalLog.create({
      data: {
        command,
        output:    output ?? null,
        isSuccess,
        ipAddress: ip,
        userAgent,
        memberId,
      },
    });

    // Check for achievement unlock
    const normalizedCmd = command.toLowerCase().trim();
    const achievementKey = COMMAND_ACHIEVEMENTS[normalizedCmd];

    let achievementUnlocked = false;

    if (achievementKey && isSuccess) {
      try {
        const achievement = await db.achievement.findUnique({
          where:  { key: achievementKey },
          select: { id: true, points: true, title: true },
        });

        if (achievement) {
          const alreadyUnlocked = await db.memberAchievement.findUnique({
            where: {
              memberId_achievementId: {
                memberId,
                achievementId: achievement.id,
              },
            },
            select: { id: true },
          });

          if (!alreadyUnlocked) {
            await db.$transaction([
              db.memberAchievement.create({
                data: { memberId, achievementId: achievement.id },
              }),
              db.labMember.update({
                where: { id: memberId },
                data:  { divergenceExperience: { increment: achievement.points } },
              }),
              db.notification.create({
                data: {
                  title:    `Achievement Unlocked: ${achievement.title}`,
                  message:  `You earned ${achievement.points} XP from the SERN Terminal. El Psy Kongroo.`,
                  type:     "SYSTEM",
                  memberId,
                },
              }),
            ]);
            achievementUnlocked = true;
          }
        }
      } catch {
        // Achievement unlock is non-critical — don't fail the request
      }
    }

    // Simulate SERN surveillance response for specific commands
    const isSuspicious = EASTER_EGG_COMMANDS.has(normalizedCmd);

    return NextResponse.json<ApiResponse<{
      logged:              boolean;
      achievementUnlocked: boolean;
      sernWarning:         boolean;
    }>>({
      success: true,
      data: {
        logged:              true,
        achievementUnlocked,
        sernWarning:         isSuspicious,
      },
      ...(isSuspicious && {
        message: "⚠ SERN has logged this command. You are being monitored.",
      }),
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[Terminal Log POST]", err);
    // Non-critical endpoint — return success even on DB error
    return NextResponse.json<ApiResponse>({ success: true });
  }
}
// =============================================================================
// src/app/api/dmail/[id]/recall/route.ts
// D-Mail Recall — POST
// Revokes a sent D-Mail, reverses the divergence shift and
// notifies all Lab Members of the world line stabilization.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import {
  shiftDivergence,
  invalidate,
  publish,
  CacheKey,
  PubSubChannel,
}                                    from "@/lib/redis";
import type { ApiResponse }          from "@/types";

// ---------------------------------------------------------------------------
// POST /api/dmail/[id]/recall
// ---------------------------------------------------------------------------

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    const session  = await requireSession();
    const memberId = session.user.memberId;
    const { id }   = params;

    // 1. Fetch D-Mail
    const dmail = await db.dMail.findUnique({
      where:  { id },
      select: {
        id:              true,
        senderId:        true,
        recipientId:     true,
        status:          true,
        divergenceShift: true,
        subject:         true,
        worldLineId:     true,
      },
    });

    if (!dmail) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "D-Mail not found in this timeline" },
        { status: 404 }
      );
    }

    // 2. Authorization — only sender or admin
    if (dmail.senderId !== memberId && session.user.role !== "ADMIN") {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Forbidden — You cannot recall this D-Mail" },
        { status: 403 }
      );
    }

    // 3. Status guard — only SENT D-Mails can be recalled
    if (dmail.status !== "SENT") {
      const statusMessages: Record<string, string> = {
        PENDING:  "D-Mail hasn't been transmitted yet — delete it instead.",
        RECEIVED: "D-Mail already received — recalling may cause a paradox.",
        RECALLED: "D-Mail has already been recalled.",
        FAILED:   "D-Mail transmission failed — nothing to recall.",
      };

      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   statusMessages[dmail.status] ?? `Cannot recall a D-Mail with status "${dmail.status}"`,
        },
        { status: 422 }
      );
    }

    // 4. Mark as recalled + update sender stats in transaction
    await db.$transaction([
      db.dMail.update({
        where: { id },
        data:  { status: "RECALLED" },
      }),
      db.labMember.update({
        where: { id: memberId },
        data:  {
          readingSteinerCount:  { increment: 1 },
          divergenceExperience: { increment: 50 }, // XP for using Reading Steiner
        },
      }),
    ]);

    // 5. Reverse divergence shift (negative delta)
    const newDivergence = await shiftDivergence(-dmail.divergenceShift);

    // 6. Notify recipient of recall (if applicable)
    if (dmail.recipientId) {
      await publish(PubSubChannel.dmail(dmail.recipientId), {
        dmailId:         dmail.id,
        subject:         dmail.subject,
        senderId:        memberId,
        senderNickname:  session.user.nickname,
        recipientId:     dmail.recipientId,
        worldLineId:     dmail.worldLineId,
        divergenceShift: -dmail.divergenceShift,
        sentAt:          new Date().toISOString(),
      });

      // DB notification for recipient
      await db.notification.create({
        data: {
          title:    `D-Mail Recalled`,
          message:  `${session.user.nickname} recalled a D-Mail sent to you: "${dmail.subject}"`,
          type:     "DMAIL",
          memberId: dmail.recipientId,
        },
      });
    }

    // 7. Broadcast system announcement
    await publish(PubSubChannel.announcement(), {
      message: `${session.user.nickname} activated Reading Steiner — world line stabilizing...`,
    });

    // 8. Invalidate caches
    await invalidate(
      CacheKey.dmail(id),
      CacheKey.dmailsByMember(memberId),
      ...(dmail.recipientId ? [CacheKey.dmailsByMember(dmail.recipientId)] : [])
    );

    return NextResponse.json<ApiResponse<{
      dmailId:        string;
      newDivergence:  number;
      divergenceDelta:number;
    }>>({
      success: true,
      message: `D-Mail recalled. Reading Steiner activated. Divergence: ${newDivergence.toFixed(6)}%`,
      data: {
        dmailId:         id,
        newDivergence,
        divergenceDelta: -dmail.divergenceShift,
      },
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[DMail/:id/recall POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Recall failed — timeline locked by SERN" },
      { status: 500 }
    );
  }
}
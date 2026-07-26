// =============================================================================
// src/app/api/dmail/[id]/route.ts
// D-Mail by ID — GET (single) and DELETE (retract pending D-Mail)
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import { getOrSet, invalidate, CacheKey, TTL } from "@/lib/redis";
import type { ApiResponse, DMail }   from "@/types";

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

const dMailSelect = {
  id:              true,
  subject:         true,
  content:         true,
  status:          true,
  sentAt:          true,
  deliveredAt:     true,
  targetTimestamp: true,
  divergenceShift: true,
  isEncrypted:     true,
  selfDestructs:   true,
  destructAt:      true,
  senderId:        true,
  recipientId:     true,
  worldLineId:     true,
  recalledById:    true,
  createdAt:       true,
  updatedAt:       true,
  sender: {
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
  recipient: {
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
// GET /api/dmail/[id]
// ---------------------------------------------------------------------------

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    const session  = await requireSession();
    const memberId = session.user.memberId;
    const { id }   = params;

    const cacheKey = CacheKey.dmail(id);

    const dmail = await getOrSet<DMail>(
      cacheKey,
      async () => {
        const d = await db.dMail.findUnique({
          where:  { id },
          select: dMailSelect,
        });

        if (!d) throw new Error("NOT_FOUND");

        return {
          ...d,
          sentAt:          d.sentAt?.toISOString()          ?? null,
          deliveredAt:     d.deliveredAt?.toISOString()     ?? null,
          targetTimestamp: d.targetTimestamp?.toISOString() ?? null,
          destructAt:      d.destructAt?.toISOString()      ?? null,
          createdAt:       d.createdAt.toISOString(),
          updatedAt:       d.updatedAt.toISOString(),
        } as DMail;
      },
      { ttl: TTL.MEDIUM }
    );

    // Only sender or recipient can read the D-Mail
    const canRead =
      dmail.senderId    === memberId ||
      dmail.recipientId === memberId ||
      session.user.role === "ADMIN";

    if (!canRead) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Forbidden — This D-Mail belongs to another timeline" },
        { status: 403 }
      );
    }

    // Mask content if encrypted and not the sender/recipient
    const response: DMail = {
      ...dmail,
      content: dmail.isEncrypted && dmail.senderId !== memberId && dmail.recipientId !== memberId
        ? "[ENCRYPTED — SERN-proof transmission]"
        : dmail.content,
    };

    return NextResponse.json<ApiResponse<DMail>>({
      success: true,
      data:    response,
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
          { success: false, error: "D-Mail not found in this timeline" },
          { status: 404 }
        );
      }
    }
    console.error("[DMail/:id GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve D-Mail" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// DELETE /api/dmail/[id]
// Only PENDING D-Mails can be deleted (before transmission).
// ---------------------------------------------------------------------------

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  try {
    const session  = await requireSession();
    const memberId = session.user.memberId;
    const { id }   = params;

    const dmail = await db.dMail.findUnique({
      where:  { id },
      select: { id: true, senderId: true, status: true },
    });

    if (!dmail) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "D-Mail not found" },
        { status: 404 }
      );
    }

    // Only sender or admin can delete
    if (dmail.senderId !== memberId && session.user.role !== "ADMIN") {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Forbidden — You cannot delete this D-Mail" },
        { status: 403 }
      );
    }

    // Only PENDING D-Mails can be deleted
    if (dmail.status !== "PENDING") {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   `Cannot delete a D-Mail with status "${dmail.status}". Only PENDING transmissions can be retracted.`,
        },
        { status: 422 }
      );
    }

    await db.dMail.delete({ where: { id } });

    // Invalidate caches
    await invalidate(
      CacheKey.dmail(id),
      CacheKey.dmailsByMember(memberId)
    );

    return NextResponse.json<ApiResponse>({
      success: true,
      message: "D-Mail retracted before transmission. Timeline unchanged.",
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[DMail/:id DELETE]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to delete D-Mail" },
      { status: 500 }
    );
  }
}
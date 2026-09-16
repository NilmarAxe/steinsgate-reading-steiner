// =============================================================================
// src/app/api/dmail/route.ts
// D-Mail API — GET (list) and POST (send)
// Handles temporal message transmission and world line divergence shifts.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import {
  redis,
  rateLimit,
  shiftDivergence,
  invalidate,
  CacheKey,
  TTL,
  publish,
  PubSubChannel,
}                                    from "@/lib/redis";
import { DIVERGENCE, RATE_LIMITS, PAGINATION } from "@/constants";
import type { ApiResponse, PaginatedResponse } from "@/types";
import type { DMail }                from "@/types";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  type:       z.enum(["sent", "received", "all"]).default("all"),
  status:     z.enum(["PENDING", "SENT", "RECEIVED", "FAILED", "RECALLED"]).optional(),
  page:       z.coerce.number().min(1).default(PAGINATION.DEFAULT_PAGE),
  pageSize:   z.coerce.number().min(1).max(PAGINATION.MAX_PAGE_SIZE).default(PAGINATION.DEFAULT_PAGE_SIZE),
  sort:       z.enum(["asc", "desc"]).default("desc"),
  worldLineId: z.string().optional(),
});

const sendDMailSchema = z.object({
  subject:         z.string().min(1).max(120),
  content:         z.string().min(1).max(2000),
  recipientId:     z.string().optional(),
  targetTimestamp: z.string().datetime().optional(),
  isEncrypted:     z.boolean().default(false),
  selfDestructs:   z.boolean().default(false),
  destructAt:      z.string().datetime().optional(),
}).refine(
  (d) => !d.selfDestructs || !!d.destructAt,
  { message: "destructAt is required when selfDestructs is true", path: ["destructAt"] }
);

// ---------------------------------------------------------------------------
// Shared select — avoids over-fetching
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
// GET /api/dmail
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    // 1. Auth
    const session = await requireSession();
    const memberId = session.user.memberId;

    // 2. Parse query params
    const { searchParams } = req.nextUrl;
    const queryParsed = listQuerySchema.safeParse({
      type:        searchParams.get("type")        ?? "all",
      status:      searchParams.get("status")      ?? undefined,
      page:        searchParams.get("page")        ?? 1,
      pageSize:    searchParams.get("pageSize")    ?? PAGINATION.DEFAULT_PAGE_SIZE,
      sort:        searchParams.get("sort")        ?? "desc",
      worldLineId: searchParams.get("worldLineId") ?? undefined,
    });

    if (!queryParsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { type, status, page, pageSize, sort, worldLineId } = queryParsed.data;

    // 3. Build where clause
    const where = {
      ...(type === "sent"     && { senderId:    memberId }),
      ...(type === "received" && { recipientId: memberId }),
      ...(type === "all"      && {
        OR: [{ senderId: memberId }, { recipientId: memberId }],
      }),
      ...(status      && { status }),
      ...(worldLineId && { worldLineId }),
    };

    // 4. Cache key for this specific query
    const cacheKey = `dmails:${memberId}:${type}:${status ?? "all"}:${page}:${pageSize}:${sort}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return NextResponse.json<ApiResponse<PaginatedResponse<DMail>>>({
        success: true,
        data:    JSON.parse(cached) as PaginatedResponse<DMail>,
      });
    }

    // 5. Query DB
    const [dmails, total] = await db.$transaction([
      db.dMail.findMany({
        where,
        select:  dMailSelect,
        orderBy: { createdAt: sort },
        skip:    (page - 1) * pageSize,
        take:    pageSize,
      }),
      db.dMail.count({ where }),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    const result: PaginatedResponse<DMail> = {
      data:       dmails as unknown as DMail[],
      total,
      page,
      pageSize,
      totalPages,
      hasNext:    page < totalPages,
      hasPrev:    page > 1,
    };

    // 6. Cache result
    await redis.setex(cacheKey, TTL.SHORT, JSON.stringify(result));

    return NextResponse.json<ApiResponse<PaginatedResponse<DMail>>>({
      success: true,
      data:    result,
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized — Lab access required" },
        { status: 401 }
      );
    }
    console.error("[D-Mail GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Temporal anomaly — failed to retrieve D-Mails" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/dmail
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    // 1. Auth
    const session  = await requireSession();
    const memberId = session.user.memberId;

    // 2. Rate limiting — max 10 D-Mails per hour
    const limit = await rateLimit(
      `dmail:send:${memberId}`,
      RATE_LIMITS.DMAIL_PER_HOUR,
      3_600
    );

    if (!limit.allowed) {
      const resetIn = Math.ceil((limit.resetAt - Date.now() / 1000) / 60);
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   `D-Mail rate limit reached. Temporal cooldown: ${resetIn} minute(s). The timeline needs to stabilize.`,
        },
        {
          status:  429,
          headers: {
            "Retry-After":          String(limit.resetAt),
            "X-RateLimit-Limit":    String(RATE_LIMITS.DMAIL_PER_HOUR),
            "X-RateLimit-Remaining":String(limit.remaining),
            "X-RateLimit-Reset":    String(limit.resetAt),
          },
        }
      );
    }

    // 3. Parse body
    const body = await req.json() as unknown;
    const parsed = sendDMailSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid D-Mail data" },
        { status: 400 }
      );
    }

    const {
      subject,
      content,
      isEncrypted,
      selfDestructs,
    } = parsed.data;

    // Normalize empty strings to null
    const recipientId     = parsed.data.recipientId     || null;
    const targetTimestamp = parsed.data.targetTimestamp || null;
    const destructAt      = parsed.data.destructAt      || null;

    // 4. Verify recipient exists (if provided)
    if (recipientId) {
      const recipient = await db.labMember.findUnique({
        where:  { id: recipientId },
        select: { id: true },
      });
      if (!recipient) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Recipient Lab Member not found in this timeline" },
          { status: 404 }
        );
      }
    }

    // 5. Get the active world line
    const activeWorldLine = await db.worldLine.findFirst({
      where:   { state: "ACTIVE" },
      select:  { id: true, divergenceValue: true },
      orderBy: { createdAt: "desc" },
    });

    if (!activeWorldLine) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "No active world line found — temporal paradox detected" },
        { status: 500 }
      );
    }

    // 6. Calculate divergence shift
    const divergenceShift = DIVERGENCE.DEFAULT_SHIFT;

    // 7. Create D-Mail + update member stats in a transaction
    const [dmail] = await db.$transaction([
      db.dMail.create({
        data: {
          subject,
          content,
          status:          "SENT",
          sentAt:          new Date(),
          targetTimestamp: targetTimestamp ? new Date(targetTimestamp) : null,
          divergenceShift,
          isEncrypted,
          selfDestructs,
          destructAt:      destructAt ? new Date(destructAt) : null,
          senderId:        memberId,
          recipientId:     recipientId ?? null,
          worldLineId:     activeWorldLine.id,
        },
        select: dMailSelect,
      }),

      db.labMember.update({
        where: { id: memberId },
        data:  {
          dMailsSent:           { increment: 1 },
          divergenceExperience: { increment: divergenceShift * 1000 },
        },
      }),

      // Update recipient stats if applicable
      ...(recipientId
        ? [db.labMember.update({
            where: { id: recipientId },
            data:  { dMailsReceived: { increment: 1 } },
          })]
        : []
      ),
    ]);

    // 8. Shift world line divergence
    const newDivergence = await shiftDivergence(divergenceShift);

    // 9. Notify recipient in real-time (if specified)
    if (recipientId) {
      await publish(PubSubChannel.dmail(recipientId), {
        dmailId:         dmail.id,
        subject:         dmail.subject,
        senderId:        memberId,
        senderNickname:  session.user.nickname,
        recipientId,
        worldLineId:     activeWorldLine.id,
        divergenceShift,
        sentAt:          new Date().toISOString(),
      });

      // Create notification in DB
      await db.notification.create({
        data: {
          title:     `D-Mail from ${session.user.nickname}`,
          message:   `You received a D-Mail: "${subject}"`,
          type:      "DMAIL",
          memberId:  recipientId,
          actionUrl: ROUTES_MAP.DMAIL,
        },
      });
    }

    // 10. Invalidate caches
    await Promise.all([
      invalidate(
        CacheKey.dmailsByMember(memberId),
        `dmails:${memberId}:sent:all:1:${PAGINATION.DEFAULT_PAGE_SIZE}:desc`,
        `dmails:${memberId}:all:all:1:${PAGINATION.DEFAULT_PAGE_SIZE}:desc`,
      ),
      ...(recipientId
        ? [invalidate(
            CacheKey.dmailsByMember(recipientId),
            `dmails:${recipientId}:received:all:1:${PAGINATION.DEFAULT_PAGE_SIZE}:desc`,
          )]
        : []
      ),
    ]);

    // Re-fetch D-Mail with all relations populated
    const dmailFull = await db.dMail.findUnique({
      where:  { id: dmail.id },
      select: dMailSelect,
    });

    return NextResponse.json<ApiResponse<{ dmail: typeof dmail; newDivergence: number }>>(
      {
        success: true,
        message: `D-Mail transmitted. World line shifted to ${newDivergence.toFixed(6)}%.`,
        data:    { dmail: dmailFull ?? dmail, newDivergence },
      },
      { status: 201 }
    );

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized — Lab access required" },
        { status: 401 }
      );
    }
    console.error("[D-Mail POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Temporal paradox — D-Mail transmission failed" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// Internal route map (avoids circular import from @/constants)
// ---------------------------------------------------------------------------
const ROUTES_MAP = { DMAIL: "/lab/dmail" } as const;
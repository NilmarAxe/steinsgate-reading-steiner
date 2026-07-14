// =============================================================================
// src/app/api/worldlines/route.ts
// World Lines API — GET (list) and POST (create)
// Manages the branching timeline tree and divergence field transitions.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession, requireAdmin } from "@/lib/auth";
import {
  redis,
  rateLimit,
  getOrSet,
  invalidate,
  publish,
  CacheKey,
  PubSubChannel,
  TTL,
}                                    from "@/lib/redis";
import { DIVERGENCE, PAGINATION }    from "@/constants";
import { getDivergenceColor }        from "@/constants";
import type { ApiResponse, PaginatedResponse, WorldLine } from "@/types";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  state:    z.enum(["ACTIVE", "DIVERGED", "COLLAPSED", "CONVERGENT", "STEINS_GATE"]).optional(),
  page:     z.coerce.number().min(1).default(PAGINATION.DEFAULT_PAGE),
  pageSize: z.coerce.number().min(1).max(100).default(PAGINATION.DEFAULT_PAGE_SIZE),
  sort:     z.enum(["divergenceValue", "createdAt", "memberCount", "dMailCount"]).default("divergenceValue"),
  order:    z.enum(["asc", "desc"]).default("asc"),
  parentId: z.string().optional(),
  includeCollapsed: z.coerce.boolean().default(false),
});

const createWorldLineSchema = z.object({
  name:              z.string().min(2).max(80),
  divergenceValue:   z
    .number()
    .min(DIVERGENCE.MIN_SHIFT)
    .max(DIVERGENCE.MAX)
    .refine(
      (v) => /^\d+\.\d{1,6}$/.test(v.toFixed(6)),
      { message: "Divergence value must have up to 6 decimal places" }
    ),
  description:       z.string().max(500).optional(),
  color:             z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid hex color")
    .optional(),
  parentWorldLineId: z.string().optional(),
  triggerDMailId:    z.string().optional(),
});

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
// GET /api/worldlines
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    // 1. Auth
    await requireSession();

    // 2. Parse query
    const { searchParams } = req.nextUrl;
    const parsed = listQuerySchema.safeParse({
      state:            searchParams.get("state")            ?? undefined,
      page:             searchParams.get("page")             ?? 1,
      pageSize:         searchParams.get("pageSize")         ?? PAGINATION.DEFAULT_PAGE_SIZE,
      sort:             searchParams.get("sort")             ?? "divergenceValue",
      order:            searchParams.get("order")            ?? "asc",
      parentId:         searchParams.get("parentId")         ?? undefined,
      includeCollapsed: searchParams.get("includeCollapsed") ?? false,
    });

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { state, page, pageSize, sort, order, parentId, includeCollapsed } = parsed.data;

    // 3. Build where clause
    const where = {
      ...(state    && { state }),
      ...(parentId && { parentWorldLineId: parentId }),
      ...(!includeCollapsed && !state && { state: { not: "COLLAPSED" as const } }),
    };

    // 4. Cache key
    const cacheKey = `worldlines:list:${JSON.stringify({ state, page, pageSize, sort, order, parentId, includeCollapsed })}`;

    const cached = await redis.get(cacheKey);
    if (cached) {
      return NextResponse.json<ApiResponse<PaginatedResponse<WorldLine>>>({
        success: true,
        data:    JSON.parse(cached) as PaginatedResponse<WorldLine>,
      });
    }

    // 5. Query
    const [worldLines, total] = await db.$transaction([
      db.worldLine.findMany({
        where,
        select:  worldLineSelect,
        orderBy: { [sort]: order },
        skip:    (page - 1) * pageSize,
        take:    pageSize,
      }),
      db.worldLine.count({ where }),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    const result: PaginatedResponse<WorldLine> = {
      data:      worldLines as unknown as WorldLine[],
      total,
      page,
      pageSize,
      totalPages,
      hasNext:   page < totalPages,
      hasPrev:   page > 1,
    };

    // 6. Cache
    await redis.setex(cacheKey, TTL.MEDIUM, JSON.stringify(result));

    return NextResponse.json<ApiResponse<PaginatedResponse<WorldLine>>>({
      success: true,
      data:    result,
    });

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[WorldLines GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve world lines" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/worldlines
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    // 1. Auth — only admins can manually create world lines
    const session = await requireAdmin();

    // 2. Rate limit — prevent timeline spam
    const limit = await rateLimit(
      `worldline:create:${session.user.memberId}`,
      5,    // max 5 per hour
      3_600
    );

    if (!limit.allowed) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "World line creation rate limit reached. Timeline must stabilize." },
        { status: 429 }
      );
    }

    // 3. Parse body
    const body   = await req.json() as unknown;
    const parsed = createWorldLineSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid world line data" },
        { status: 400 }
      );
    }

    const {
      name,
      divergenceValue,
      description,
      color,
      parentWorldLineId,
      triggerDMailId,
    } = parsed.data;

    // 4. Check for duplicate divergence value
    const existing = await db.worldLine.findUnique({
      where:  { divergenceValue },
      select: { id: true, name: true },
    });

    if (existing) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   `A world line at divergence ${divergenceValue.toFixed(6)}% already exists: "${existing.name}"`,
        },
        { status: 409 }
      );
    }

    // 5. Validate parent exists (if provided)
    if (parentWorldLineId) {
      const parent = await db.worldLine.findUnique({
        where:  { id: parentWorldLineId },
        select: { id: true, state: true },
      });

      if (!parent) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Parent world line not found" },
          { status: 404 }
        );
      }

      if (parent.state === "COLLAPSED") {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Cannot branch from a collapsed world line" },
          { status: 422 }
        );
      }
    }

    // 6. Validate trigger D-Mail (if provided)
    if (triggerDMailId) {
      const dmail = await db.dMail.findUnique({
        where:  { id: triggerDMailId },
        select: { id: true },
      });

      if (!dmail) {
        return NextResponse.json<ApiResponse>(
          { success: false, error: "Trigger D-Mail not found" },
          { status: 404 }
        );
      }
    }

    // 7. Determine world line state based on divergence value
    const state = getWorldLineState(divergenceValue);

    // 8. Determine color — use provided or derive from divergence
    const resolvedColor = color ?? getDivergenceColor(divergenceValue);

    // 9. Create world line
    const worldLine = await db.worldLine.create({
      data: {
        name,
        divergenceValue,
        state,
        description:       description ?? null,
        color:             resolvedColor,
        parentWorldLineId: parentWorldLineId ?? null,
        triggerDMailId:    triggerDMailId    ?? null,
      },
      select: worldLineSelect,
    });

    // 10. If this is a Steins;Gate line, broadcast a global alert
    if (state === "STEINS_GATE") {
      await publish(PubSubChannel.sernAlert(), {
        level:     "OPERATION_URD",
        message:   `Steins;Gate world line detected at divergence ${divergenceValue.toFixed(6)}%. Reading Steiner activated.`,
        timestamp: new Date().toISOString(),
      });
    } else {
      // Broadcast world line creation
      await publish(PubSubChannel.divergence(), {
        previous:  divergenceValue,
        current:   divergenceValue,
        delta:     0,
        timestamp: new Date().toISOString(),
      });
    }

    // 11. Invalidate world lines cache
    await invalidateWorldLinesCache();

    return NextResponse.json<ApiResponse<{ worldLine: typeof worldLine }>>(
      {
        success: true,
        message: `World line "${name}" created at divergence ${divergenceValue.toFixed(6)}%.`,
        data:    { worldLine },
      },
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
          { success: false, error: "Forbidden — Only the Mad Scientist can create world lines" },
          { status: 403 }
        );
      }
    }
    console.error("[WorldLines POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to create world line — temporal paradox" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Determine the WorldLineState from a divergence value.
 */
function getWorldLineState(
  value: number
): "ACTIVE" | "DIVERGED" | "STEINS_GATE" | "CONVERGENT" {
  if (Math.abs(value - DIVERGENCE.STEINS_GATE) < 0.000001) {
    return "STEINS_GATE";
  }
  if (value >= 1.000001) {
    return "CONVERGENT"; // Beta attractor — SERN convergence
  }
  return "DIVERGED";
}

/**
 * Invalidate all world line list caches.
 * Uses a pattern scan since query params vary.
 */
async function invalidateWorldLinesCache(): Promise<void> {
  // Invalidate the shared all-world-lines cache
  await invalidate(CacheKey.allWorldLines());

  // Scan and delete all paginated list caches
  let cursor = "0";
  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      "worldlines:list:*",
      "COUNT",
      50
    );
    cursor = nextCursor;
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } while (cursor !== "0");
}
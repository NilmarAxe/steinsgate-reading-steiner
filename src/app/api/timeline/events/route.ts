// =============================================================================
// src/app/api/timeline/events/route.ts
// Timeline Events API — GET (list) and POST (create)
// Canon events are seeded; users can create their own in any world line.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import { getOrSet, invalidate, TTL } from "@/lib/redis";
import { PAGINATION }                from "@/constants";
import { paginatedResponse }         from "@/lib/utils";
import type { ApiResponse, PaginatedResponse, TimelineEvent } from "@/types";

// ---------------------------------------------------------------------------
// Query schema
// ---------------------------------------------------------------------------

const querySchema = z.object({
  page:        z.coerce.number().min(1).default(PAGINATION.DEFAULT_PAGE),
  pageSize:    z.coerce.number().min(1).max(100).default(PAGINATION.DEFAULT_PAGE_SIZE),
  worldLineId: z.string().optional(),
  isCanon:     z.enum(["true", "false"]).optional(),
  sort:        z.enum(["eventDate", "createdAt"]).default("eventDate"),
  order:       z.enum(["asc", "desc"]).default("asc"),
});

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

const eventSelect = {
  id:          true,
  title:       true,
  description: true,
  eventDate:   true,
  isCanon:     true,
  worldLineId: true,
  createdAt:   true,
} as const;

// ---------------------------------------------------------------------------
// GET /api/timeline/events
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await requireSession();

    const { searchParams } = req.nextUrl;
    const parsed = querySchema.safeParse({
      page:        searchParams.get("page")        ?? 1,
      pageSize:    searchParams.get("pageSize")    ?? PAGINATION.DEFAULT_PAGE_SIZE,
      worldLineId: searchParams.get("worldLineId") ?? undefined,
      isCanon:     searchParams.get("isCanon")     ?? undefined,
      sort:        searchParams.get("sort")        ?? "eventDate",
      order:       searchParams.get("order")       ?? "asc",
    });

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { page, pageSize, worldLineId, isCanon, sort, order } = parsed.data;

    const where = {
      ...(worldLineId && { worldLineId }),
      ...(isCanon !== undefined && { isCanon: isCanon === "true" }),
    };

    const cacheKey = `timeline:events:${worldLineId ?? "all"}:${isCanon ?? "all"}:${page}:${pageSize}:${sort}:${order}`;

    const result = await getOrSet<PaginatedResponse<TimelineEvent>>(
      cacheKey,
      async () => {
        const [events, total] = await db.$transaction([
          db.timelineEvent.findMany({
            where,
            select:  eventSelect,
            orderBy: { [sort]: order },
            skip:    (page - 1) * pageSize,
            take:    pageSize,
          }),
          db.timelineEvent.count({ where }),
        ]);

        const formatted = events.map((e) => ({
          ...e,
          eventDate: e.eventDate.toISOString(),
          createdAt: e.createdAt.toISOString(),
        })) as TimelineEvent[];

        return paginatedResponse(formatted, total, page, pageSize);
      },
      { ttl: TTL.LONG }
    );

    return NextResponse.json<ApiResponse<PaginatedResponse<TimelineEvent>>>({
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
    console.error("[Timeline Events GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve timeline events" },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/timeline/events
// Lab Members can create events in any active world line.
// ---------------------------------------------------------------------------

const createEventSchema = z.object({
  title:       z.string().min(2).max(120),
  description: z.string().min(1).max(1000),
  eventDate:   z.string().datetime("Invalid date format — use ISO 8601"),
  worldLineId: z.string().min(1, "World line ID is required"),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireSession();

    const body   = await req.json() as unknown;
    const parsed = createEventSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: parsed.error.errors[0]?.message ?? "Invalid event data" },
        { status: 400 }
      );
    }

    const { title, description, eventDate, worldLineId } = parsed.data;

    // Verify world line exists and is not collapsed
    const worldLine = await db.worldLine.findUnique({
      where:  { id: worldLineId },
      select: { id: true, state: true, name: true },
    });

    if (!worldLine) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "World line not found" },
        { status: 404 }
      );
    }

    if (worldLine.state === "COLLAPSED") {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   `World line "${worldLine.name}" has been collapsed — no events can be added to an erased timeline.`,
        },
        { status: 422 }
      );
    }

    const event = await db.timelineEvent.create({
      data: {
        title,
        description,
        eventDate:   new Date(eventDate),
        isCanon:     false, // User-created events are never canon
        worldLineId,
      },
      select: eventSelect,
    });

    // Invalidate timeline cache for this world line
    await invalidate(
      `timeline:events:${worldLineId}:all:1:${PAGINATION.DEFAULT_PAGE_SIZE}:eventDate:asc`,
      `timeline:events:all:all:1:${PAGINATION.DEFAULT_PAGE_SIZE}:eventDate:asc`
    );

    const result: TimelineEvent = {
      ...event,
      eventDate: event.eventDate.toISOString(),
      createdAt: event.createdAt.toISOString(),
    };

    return NextResponse.json<ApiResponse<TimelineEvent>>(
      { success: true, data: result },
      { status: 201 }
    );

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    console.error("[Timeline Events POST]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to create timeline event" },
      { status: 500 }
    );
  }
}
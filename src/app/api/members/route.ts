// =============================================================================
// src/app/api/members/route.ts
// Lab Members API — GET (list with filters)
// Returns paginated list of Lab Members with optional filters.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { requireSession }            from "@/lib/auth";
import { getOrSet, CacheKey, TTL }   from "@/lib/redis";
import { PAGINATION }                from "@/constants";
import { paginatedResponse }         from "@/lib/utils";
import type { ApiResponse, PaginatedResponse, LabMemberSummary } from "@/types";

// ---------------------------------------------------------------------------
// Query schema
// ---------------------------------------------------------------------------

const querySchema = z.object({
  page:     z.coerce.number().min(1).default(PAGINATION.DEFAULT_PAGE),
  pageSize: z.coerce.number().min(1).max(100).default(PAGINATION.DEFAULT_PAGE_SIZE),
  online:   z.enum(["true", "false"]).optional(),
  role:     z.enum(["LAB_MEMBER", "ADMIN", "OBSERVER"]).optional(),
  search:   z.string().max(50).optional(),
  sort:     z.enum(["memberNumber", "nickname", "joinedAt", "divergenceExperience"]).default("memberNumber"),
  order:    z.enum(["asc", "desc"]).default("asc"),
});

// ---------------------------------------------------------------------------
// GET /api/members
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await requireSession();

    const { searchParams } = req.nextUrl;
    const parsed = querySchema.safeParse({
      page:     searchParams.get("page")     ?? 1,
      pageSize: searchParams.get("pageSize") ?? PAGINATION.DEFAULT_PAGE_SIZE,
      online:   searchParams.get("online")   ?? undefined,
      role:     searchParams.get("role")     ?? undefined,
      search:   searchParams.get("search")   ?? undefined,
      sort:     searchParams.get("sort")     ?? "memberNumber",
      order:    searchParams.get("order")    ?? "asc",
    });

    if (!parsed.success) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { page, pageSize, online, role, search, sort, order } = parsed.data;

    // Build where clause
    const where = {
      ...(online !== undefined && { isOnline: online === "true" }),
      ...(role   !== undefined && { role }),
      ...(search && {
        OR: [
          { nickname:     { contains: search, mode: "insensitive" as const } },
          { title:        { contains: search, mode: "insensitive" as const } },
          { catchphrase:  { contains: search, mode: "insensitive" as const } },
        ],
      }),
    };

    // Cache key — skip cache if searching
    const cacheKey = search
      ? null
      : `members:list:${online ?? "all"}:${role ?? "all"}:${page}:${pageSize}:${sort}:${order}`;

    const fetcher = async () => {
      const [members, total] = await db.$transaction([
        db.labMember.findMany({
          where,
          select: {
            id:           true,
            memberNumber: true,
            nickname:     true,
            title:        true,
            avatarUrl:    true,
            isOnline:     true,
            role:         true,
          },
          orderBy: { [sort]: order },
          skip:    (page - 1) * pageSize,
          take:    pageSize,
        }),
        db.labMember.count({ where }),
      ]);

      return paginatedResponse(
        members as LabMemberSummary[],
        total,
        page,
        pageSize
      );
    };

    const result = cacheKey
      ? await getOrSet<PaginatedResponse<LabMemberSummary>>(
          cacheKey,
          fetcher,
          { ttl: TTL.SHORT }
        )
      : await fetcher();

    return NextResponse.json<ApiResponse<PaginatedResponse<LabMemberSummary>>>({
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
    console.error("[Members GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to retrieve Lab Members" },
      { status: 500 }
    );
  }
}
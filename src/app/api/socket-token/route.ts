// =============================================================================
// src/app/api/socket-token/route.ts
// Socket Token API — GET
// Issues a short-lived token that the browser sends to the Socket.io server.
// The NextAuth session cookie is HttpOnly and belongs to the Vercel domain, so
// the browser cannot read it and it is never sent to the real-time server.
// El Psy Kongroo.
// =============================================================================

import { NextResponse } from "next/server";
import { encode }       from "next-auth/jwt";

import { requireSession } from "@/lib/auth";
import type { ApiResponse } from "@/types";

// Depends on the logged-in session — never pre-render or cache
export const dynamic = "force-dynamic";

/** The token is only checked when the socket connects, so a few minutes is enough */
const TOKEN_TTL_SECONDS = 5 * 60;

// ---------------------------------------------------------------------------
// GET /api/socket-token
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  try {
    // 1. Auth — only logged-in Lab Members get a token
    const session = await requireSession();

    // 2. The same secret must be configured on the Socket.io server
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error("[Socket Token] JWT_SECRET is not defined");
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Real-time channel is not configured" },
        { status: 500 }
      );
    }

    // 3. Sign a short-lived token with only what the socket server needs
    const token = await encode({
      token: {
        type:         "socket",
        id:           session.user.memberId,
        memberId:     session.user.memberId,
        nickname:     session.user.nickname,
        title:        session.user.title,
        memberNumber: session.user.memberNumber,
        role:         session.user.role,
      },
      secret,
      maxAge: TOKEN_TTL_SECONDS,
    });

    return NextResponse.json<ApiResponse<{ token: string; expiresIn: number }>>(
      { success: true, data: { token, expiresIn: TOKEN_TTL_SECONDS } },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch (err) {
    if (err instanceof Error && err.message.includes("Unauthorized")) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Unauthorized — Lab access required" },
        { status: 401 }
      );
    }
    console.error("[Socket Token GET]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Failed to open the real-time channel" },
      { status: 500 }
    );
  }
}
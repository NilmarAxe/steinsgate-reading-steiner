// =============================================================================
// middleware.ts
// Next.js Edge Middleware — Future Gadget Lab Route Guard
// Protects /lab/* and /api/* routes, validates JWT sessions,
// injects security headers and handles SERN detection redirects.
// El Psy Kongroo.
// =============================================================================

import { NextResponse }  from "next/server";
import type { NextRequest } from "next/server";
import { getToken }      from "next-auth/jwt";

// ---------------------------------------------------------------------------
// Route configuration
// ---------------------------------------------------------------------------

/** Routes that require authentication */
const PROTECTED_ROUTES = [
  "/lab",
  "/dmail",
  "/worldlines",
  "/chat",
  "/microwave",
  "/terminal",
  "/timeline",
  "/profile",
];

/** API routes that require authentication */
const PROTECTED_API_ROUTES = [
  "/api/dmail",
  "/api/worldlines",
  "/api/members",
  "/api/chat",
  "/api/divergence",
  "/api/terminal",
  "/api/achievements",
  "/api/notifications",
];

/** Routes that only ADMIN can access */
const ADMIN_ROUTES = [
  "/admin",
  "/api/admin",
];

/** Public routes — always accessible */
const PUBLIC_ROUTES = [
  "/",
  "/auth",
  "/api/auth",
  "/api/status",
  "/_next",
  "/favicon.ico",
  "/icons",
  "/sounds",
  "/manifest.json",
  "/og-image.png",
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isPublic(pathname: string): boolean {
  // "/" must match exactly — with startsWith, every path begins with "/"
  // and the whole app would be treated as public.
  if (pathname === "/") return true;

  return PUBLIC_ROUTES
    .filter((route) => route !== "/")
    .some((route) => pathname.startsWith(route));
}

function isProtectedPage(pathname: string): boolean {
  return PROTECTED_ROUTES.some((route) => pathname.startsWith(route));
}

function isProtectedApi(pathname: string): boolean {
  return PROTECTED_API_ROUTES.some((route) => pathname.startsWith(route));
}

function isAdminRoute(pathname: string): boolean {
  return ADMIN_ROUTES.some((route) => pathname.startsWith(route));
}

function buildSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Frame-Options",           "DENY");
  res.headers.set("X-Content-Type-Options",    "nosniff");
  res.headers.set("Referrer-Policy",           "strict-origin-when-cross-origin");
  res.headers.set("X-Lab-Version",             process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0");
  res.headers.set("X-El-Psy-Kongroo",         "true"); // Lab signature header
  return res;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  // Always allow public routes without any checks
  if (isPublic(pathname)) {
    return buildSecurityHeaders(NextResponse.next());
  }

  // ---------------------------------------------------------------------------
  // JWT validation
  // ---------------------------------------------------------------------------

  let token: Awaited<ReturnType<typeof getToken>> = null;

  try {
    token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET!,
    });
  } catch {
    // Token decode failure — treat as unauthenticated
    token = null;
  }

  // ---------------------------------------------------------------------------
  // Admin route guard
  // ---------------------------------------------------------------------------

  if (isAdminRoute(pathname)) {
    if (!token) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { success: false, error: "Unauthorized — Lab access required" },
          { status: 401 }
        );
      }
      const url = req.nextUrl.clone();
      url.pathname = "/auth";
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }

    if (token.role !== "ADMIN") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { success: false, error: "Forbidden — Only the Mad Scientist has access" },
          { status: 403 }
        );
      }
      const url = req.nextUrl.clone();
      url.pathname = "/lab";
      return NextResponse.redirect(url);
    }

    return buildSecurityHeaders(NextResponse.next());
  }

  // ---------------------------------------------------------------------------
  // Protected API guard
  // ---------------------------------------------------------------------------

  if (isProtectedApi(pathname)) {
    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error:   "Unauthorized — D-Mail transmission requires Lab Member authentication",
        },
        {
          status:  401,
          headers: {
            "WWW-Authenticate": 'Bearer realm="Future Gadget Lab"',
          },
        }
      );
    }

    // Inject member context into request headers for API routes
    const res = NextResponse.next();
    res.headers.set("X-Member-Id",     String(token.memberId ?? ""));
    res.headers.set("X-Member-Number", String(token.memberNumber ?? ""));
    res.headers.set("X-Member-Role",   String(token.role ?? "LAB_MEMBER"));
    buildSecurityHeaders(res);
    return res;
  }

  // ---------------------------------------------------------------------------
  // Protected page guard
  // ---------------------------------------------------------------------------

  if (isProtectedPage(pathname)) {
    if (!token) {
      const url = req.nextUrl.clone();
      url.pathname = "/auth";
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }

    // Inject member headers for Server Components
    const res = NextResponse.next();
    res.headers.set("X-Member-Id",     String(token.memberId ?? ""));
    res.headers.set("X-Member-Number", String(token.memberNumber ?? ""));
    res.headers.set("X-Member-Role",   String(token.role ?? "LAB_MEMBER"));
    buildSecurityHeaders(res);
    return res;
  }

  // ---------------------------------------------------------------------------
  // Redirect authenticated users away from /auth
  // ---------------------------------------------------------------------------

  if (pathname === "/auth" && token) {
    const url = req.nextUrl.clone();
    url.pathname = "/lab";
    return NextResponse.redirect(url);
  }

  return buildSecurityHeaders(NextResponse.next());
}

// ---------------------------------------------------------------------------
// Matcher — only run middleware on relevant paths
// ---------------------------------------------------------------------------

export const config = {
  matcher: [
    /*
     * Match all paths EXCEPT:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - Public media files
     */
    "/((?!_next/static|_next/image|favicon\\.ico|icons/|sounds/|og-image\\.png|manifest\\.json).*)",
  ],
};
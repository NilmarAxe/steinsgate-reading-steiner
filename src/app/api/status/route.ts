// =============================================================================
// src/app/api/status/route.ts
// Health Check — Future Gadget Lab Status Endpoint
// Used by Dockerfile HEALTHCHECK, Docker Compose, uptime monitors
// and the Lab dashboard status footer.
// El Psy Kongroo.
// =============================================================================

import { NextResponse }  from "next/server";
import { checkDatabaseConnection } from "@/lib/db";
import { checkRedisConnection }    from "@/lib/redis";
import { APP }                     from "@/constants";

// Always run on every request. Without this, Next.js pre-renders the route once
// at build time and serves that frozen answer, so the checks never run again.
export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ServiceStatus {
  status:  "ok" | "degraded" | "down";
  latency: number; // ms
}

interface StatusResponse {
  status:    "ok" | "degraded" | "down";
  version:   string;
  timestamp: string;
  uptime:    number; // seconds
  services: {
    database: ServiceStatus;
    redis:    ServiceStatus;
    app:      ServiceStatus;
  };
  divergence: string;
}

// ---------------------------------------------------------------------------
// GET /api/status
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  const start = Date.now();

  // Check database
  const dbStart = Date.now();
  const dbOk    = await checkDatabaseConnection();
  const dbLatency = Date.now() - dbStart;

  // Check Redis
  const redisStart = Date.now();
  const redisOk    = await checkRedisConnection();
  const redisLatency = Date.now() - redisStart;

  // Overall status
  const allOk    = dbOk && redisOk;
  const anyDown  = !dbOk || !redisOk;

  const overallStatus: StatusResponse["status"] = allOk
    ? "ok"
    : anyDown
      ? "degraded"
      : "down";

  const body: StatusResponse = {
    status:    overallStatus,
    version:   APP.VERSION,
    timestamp: new Date().toISOString(),
    uptime:    process.uptime(),
    services: {
      database: {
        status:  dbOk ? "ok" : "down",
        latency: dbLatency,
      },
      redis: {
        status:  redisOk ? "ok" : "down",
        latency: redisLatency,
      },
      app: {
        status:  "ok",
        latency: Date.now() - start,
      },
    },
    divergence: process.env.NEXT_PUBLIC_INITIAL_DIVERGENCE ?? "0.571024",
  };

  const httpStatus = overallStatus === "ok" ? 200 : 503;

  return NextResponse.json(body, {
    status: httpStatus,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Lab-Version": APP.VERSION,
    },
  });
}
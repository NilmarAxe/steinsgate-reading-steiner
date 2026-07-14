// =============================================================================
// src/lib/db.ts
// Prisma Client — Singleton pattern for Next.js
// Prevents multiple instances during hot-reload in development.
// El Psy Kongroo.
// =============================================================================

import { PrismaClient } from "@prisma/client";

// ---------------------------------------------------------------------------
// Logging configuration per environment
// ---------------------------------------------------------------------------
const logLevels: ("query" | "info" | "warn" | "error")[] =
  process.env.NODE_ENV === "development"
    ? ["query", "info", "warn", "error"]
    : ["warn", "error"];

// ---------------------------------------------------------------------------
// Prisma Client factory
// ---------------------------------------------------------------------------
const createPrismaClient = () =>
  new PrismaClient({
    log: logLevels,
    errorFormat: process.env.NODE_ENV === "development" ? "pretty" : "minimal",
  });

// ---------------------------------------------------------------------------
// Global singleton — avoids exhausting DB connections on hot-reload
// ---------------------------------------------------------------------------
const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

// ---------------------------------------------------------------------------
// Typed re-export for convenience
// ---------------------------------------------------------------------------
export type Database = typeof db;

// ---------------------------------------------------------------------------
// Health check — used by API status routes
// ---------------------------------------------------------------------------
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    console.error("[DB] Connection check failed — temporal anomaly detected");
    return false;
  }
}

// ---------------------------------------------------------------------------
// Graceful shutdown — used in server context (Docker / Node server)
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV === "production") {
  process.on("beforeExit", async () => {
    await db.$disconnect();
    console.info("[DB] Prisma disconnected — Reading Steiner complete");
  });
}
// =============================================================================
// src/lib/redis.ts
// Redis Client — ioredis singleton with cache helpers, pub/sub and
// rate-limiting utilities for the Future Gadget Lab.
// El Psy Kongroo.
// =============================================================================

import Redis from "ioredis";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface CacheOptions {
  /** TTL in seconds. Defaults to 300 (5 minutes). */
  ttl?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // Unix timestamp (seconds)
}

// ---------------------------------------------------------------------------
// Connection factory
// ---------------------------------------------------------------------------
const createRedisClient = (lazyConnect = true) => {
  const url = process.env.REDIS_URL;

  if (!url) {
    throw new Error(
      "[Redis] REDIS_URL is not defined — check your .env.local file"
    );
  }

  const client = new Redis(url, {
    lazyConnect,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    connectTimeout: 10_000,
    // TLS required for Upstash (rediss:// protocol)
    tls: url.startsWith("rediss://") ? {} : undefined,
    retryStrategy(times) {
      // Serverless functions give up quickly. The long-running Socket.io server
      // sets REDIS_RETRY_FOREVER=true so it never stops listening after a blip.
      if (times > 5 && process.env.REDIS_RETRY_FOREVER !== "true") {
        console.error(
          `[Redis] Could not reconnect after ${times} attempts — temporal paradox`
        );
        return null; // Stop retrying
      }
      return Math.min(times * 500, 3000);
    },
    reconnectOnError(err) {
      const targetErrors = ["READONLY", "ECONNRESET", "ETIMEDOUT"];
      return targetErrors.some((e) => err.message.includes(e));
    },
  });

  client.on("connect", () =>
    console.info("[Redis] Connected — D-Mail transmission channel open")
  );
  client.on("ready", () =>
    console.info("[Redis] Ready — Future Gadget Lab cache online")
  );
  client.on("error", (err: Error) =>
    console.error("[Redis] Error:", err.message)
  );
  client.on("close", () =>
    console.warn("[Redis] Connection closed — channel interrupted")
  );
  client.on("reconnecting", () =>
    console.info("[Redis] Reconnecting — attempting timeline restoration...")
  );

  return client;
};

// ---------------------------------------------------------------------------
// Singleton — pub/sub requires separate client instances
// ---------------------------------------------------------------------------
const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
  redisSub: Redis | undefined;
  redisPub: Redis | undefined;
};

/** Main client — for GET/SET/DEL and general cache operations */
export const redis = globalForRedis.redis ?? createRedisClient();

// Pub/sub clients connect lazily (on the first publish/subscribe), so serverless
// functions that never use them do not open extra connections.

/** Publisher — for Socket.io pub/sub across instances */
export const redisPub = globalForRedis.redisPub ?? createRedisClient();

/** Subscriber — for Socket.io pub/sub across instances */
export const redisSub = globalForRedis.redisSub ?? createRedisClient();

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
  globalForRedis.redisPub = redisPub;
  globalForRedis.redisSub = redisSub;
}

// ---------------------------------------------------------------------------
// Cache Keys — namespaced constants
// ---------------------------------------------------------------------------
export const CacheKey = {
  // Session / auth
  session: (token: string) => `session:${token}`,
  userById: (id: string) => `user:${id}`,

  // Lab Members
  labMember: (id: string) => `lab_member:${id}`,
  labMemberByNick: (nick: string) => `lab_member:nick:${nick}`,
  onlineMembers: () => `lab:online_members`,

  // D-Mail
  dmail: (id: string) => `dmail:${id}`,
  dmailsByMember: (memberId: string) => `dmails:member:${memberId}`,
  pendingDMails: () => `dmails:pending`,

  // World Lines
  worldLine: (id: string) => `worldline:${id}`,
  allWorldLines: () => `worldlines:all`,
  currentDivergence: () => `divergence:current`,

  // Chat
  chatHistory: (roomId: string) => `chat:${roomId}:history`,
  chatRoom: (roomId: string) => `chat:room:${roomId}`,

  // Rate limiting
  rateLimit: (key: string, windowId: string) => `rl:${key}:${windowId}`,

  // Divergence meter (live value)
  divergenceMeter: () => `divergence:meter:live`,

  // SERN Terminal
  terminalSession: (memberId: string) => `terminal:session:${memberId}`,
  terminalLocked: (ip: string) => `terminal:locked:${ip}`,

  // Feature flags (runtime overrides)
  featureFlag: (flag: string) => `feature:${flag}`,
} as const;

// ---------------------------------------------------------------------------
// TTL Constants (seconds)
// ---------------------------------------------------------------------------
export const TTL = {
  SHORT:     60,         // 1 minute  — live divergence, online members
  MEDIUM:    300,        // 5 minutes — D-Mail lists, member profiles
  LONG:      3_600,      // 1 hour    — world lines, achievements
  DAY:       86_400,     // 24 hours  — session cache
  WEEK:      604_800,    // 7 days    — rarely-changing data
} as const;

// ---------------------------------------------------------------------------
// Generic Cache Helpers
// ---------------------------------------------------------------------------

/**
 * Get a cached value, or compute and store it if missing.
 * @example
 * const member = await getOrSet(CacheKey.labMember(id), () => db.labMember.findUnique(...), { ttl: TTL.MEDIUM });
 */
export async function getOrSet<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: CacheOptions = {}
): Promise<T> {
  const { ttl = TTL.MEDIUM } = options;

  const cached = await redis.get(key);
  if (cached !== null) {
    return JSON.parse(cached) as T;
  }

  const value = await fetcher();
  await redis.setex(key, ttl, JSON.stringify(value));
  return value;
}

/**
 * Invalidate one or more cache keys.
 */
export async function invalidate(...keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await redis.del(...keys);
}

/**
 * Invalidate all keys matching a pattern.
 * Use sparingly — SCAN is O(N) on large keyspaces.
 */
export async function invalidatePattern(pattern: string): Promise<void> {
  let cursor = "0";
  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      pattern,
      "COUNT",
      100
    );
    cursor = nextCursor;
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } while (cursor !== "0");
}

/**
 * Store a value with an optional TTL.
 */
export async function setCache<T>(
  key: string,
  value: T,
  options: CacheOptions = {}
): Promise<void> {
  const { ttl = TTL.MEDIUM } = options;
  await redis.setex(key, ttl, JSON.stringify(value));
}

/**
 * Retrieve a cached value. Returns null if missing.
 */
export async function getCache<T>(key: string): Promise<T | null> {
  const cached = await redis.get(key);
  if (cached === null) return null;
  return JSON.parse(cached) as T;
}

// ---------------------------------------------------------------------------
// Rate Limiting — Sliding window
// ---------------------------------------------------------------------------

/**
 * Sliding-window rate limiter using Redis atomic increments.
 * @param identifier — unique key (e.g. "dmail:user_id" or "auth:ip")
 * @param limit      — max requests allowed in the window
 * @param windowSecs — window size in seconds
 */
export async function rateLimit(
  identifier: string,
  limit: number,
  windowSecs: number
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const windowId = Math.floor(now / windowSecs).toString();
  const key = CacheKey.rateLimit(identifier, windowId);
  const resetAt = (Math.floor(now / windowSecs) + 1) * windowSecs;

  const pipeline = redis.pipeline();
  pipeline.incr(key);
  pipeline.expire(key, windowSecs);
  const results = await pipeline.exec();

  const count = (results?.[0]?.[1] as number) ?? 0;
  const remaining = Math.max(0, limit - count);
  const allowed = count <= limit;

  return { allowed, remaining, resetAt };
}

// ---------------------------------------------------------------------------
// Pub/Sub Channels — namespaced
// ---------------------------------------------------------------------------
export const PubSubChannel = {
  /** Real-time chat messages */
  chat: (roomId: string) => `channel:chat:${roomId}`,

  /** World line divergence updates */
  divergence: () => `channel:divergence`,

  /** D-Mail transmission events */
  dmail: (memberId: string) => `channel:dmail:${memberId}`,

  /** Lab member presence (online/offline) */
  presence: () => `channel:presence`,

  /** SERN alert broadcasts */
  sernAlert: () => `channel:sern:alert`,

  /** Global lab announcements */
  announcement: () => `channel:announcement`,
} as const;

/**
 * Publish a typed event to a pub/sub channel.
 */
export async function publish<T>(channel: string, payload: T): Promise<void> {
  await redisPub.publish(channel, JSON.stringify(payload));
}

// ---------------------------------------------------------------------------
// Divergence Meter — Live value management
// ---------------------------------------------------------------------------

/**
 * Get the current live divergence value from Redis.
 * Falls back to the env default if not set.
 */
export async function getDivergenceValue(): Promise<number> {
  const cached = await redis.get(CacheKey.divergenceMeter());
  if (cached !== null) return parseFloat(cached);

  const defaultValue = parseFloat(
    process.env.NEXT_PUBLIC_INITIAL_DIVERGENCE ?? "0.571024"
  );
  await redis.set(CacheKey.divergenceMeter(), defaultValue.toFixed(6));
  return defaultValue;
}

/**
 * Update the divergence value by a given delta (positive or negative).
 * Returns the new value.
 */
export async function shiftDivergence(delta: number): Promise<number> {
  const current = await getDivergenceValue();
  const next = Math.max(0, Math.min(9.999999, current + delta));
  await redis.set(CacheKey.divergenceMeter(), next.toFixed(6));

  // Broadcast to all connected clients
  await publish(PubSubChannel.divergence(), {
    previous: current,
    current: next,
    delta,
    timestamp: new Date().toISOString(),
  });

  return next;
}

// ---------------------------------------------------------------------------
// Health Check
// ---------------------------------------------------------------------------
export async function checkRedisConnection(): Promise<boolean> {
  try {
    const pong = await redis.ping();
    return pong === "PONG";
  } catch {
    console.error("[Redis] Health check failed — transmission channel lost");
    return false;
  }
}

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV === "production") {
  process.on("beforeExit", async () => {
    await Promise.all([
      redis.quit(),
      redisPub.quit(),
      redisSub.quit(),
    ]);
    console.info("[Redis] All channels closed — El Psy Kongroo");
  });
}
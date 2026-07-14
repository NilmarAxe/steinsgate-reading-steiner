// =============================================================================
// src/lib/auth.ts
// NextAuth.js — Authentication configuration for the Future Gadget Lab.
// Strategy: Credentials (email + password) with JWT sessions.
// El Psy Kongroo.
// =============================================================================

import { NextAuthOptions, getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { db } from "@/lib/db";
import { redis, CacheKey, TTL, rateLimit } from "@/lib/redis";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------
const credentialsSchema = z.object({
  email:    z.string().email("Invalid email format"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

// ---------------------------------------------------------------------------
// NextAuth type augmentation
// ---------------------------------------------------------------------------
declare module "next-auth" {
  interface Session {
    user: {
      id:           string;
      email:        string;
      name:         string | null;
      image:        string | null;
      memberId:     string;
      memberNumber: number;
      nickname:     string;
      title:        string;
      role:         "LAB_MEMBER" | "ADMIN" | "OBSERVER";
    };
  }

  interface User {
    id:           string;
    email:        string;
    name:         string | null;
    image:        string | null;
    memberId:     string;
    memberNumber: number;
    nickname:     string;
    title:        string;
    role:         "LAB_MEMBER" | "ADMIN" | "OBSERVER";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id:           string;
    memberId:     string;
    memberNumber: number;
    nickname:     string;
    title:        string;
    role:         "LAB_MEMBER" | "ADMIN" | "OBSERVER";
  }
}

// ---------------------------------------------------------------------------
// NextAuth configuration
// ---------------------------------------------------------------------------
export const authOptions: NextAuthOptions = {
  // -------------------------------------------------------------------------
  // Adapter — Prisma (persists accounts, sessions, verification tokens)
  // -------------------------------------------------------------------------
  adapter: PrismaAdapter(db) as NextAuthOptions["adapter"],

  // -------------------------------------------------------------------------
  // Session — JWT strategy (stateless, works with Edge runtime)
  // -------------------------------------------------------------------------
  session: {
    strategy:  "jwt",
    maxAge:    30 * 24 * 60 * 60, // 30 days
    updateAge: 24 * 60 * 60,      // Refresh token every 24h
  },

  // -------------------------------------------------------------------------
  // JWT
  // -------------------------------------------------------------------------
  jwt: {
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },

  // -------------------------------------------------------------------------
  // Pages — custom routes
  // -------------------------------------------------------------------------
  pages: {
    signIn:  "/auth",
    signOut: "/auth",
    error:   "/auth",
  },

  // -------------------------------------------------------------------------
  // Providers
  // -------------------------------------------------------------------------
  providers: [
    CredentialsProvider({
      id:   "credentials",
      name: "Lab Member Credentials",
      credentials: {
        email:    { label: "Email",    type: "email"    },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials, req) {
        // -------------------------------------------------------------------
        // 1. Validate input shape
        // -------------------------------------------------------------------
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          throw new Error("Invalid credentials format");
        }

        const { email, password } = parsed.data;

        // -------------------------------------------------------------------
        // 2. Rate limiting — max 5 attempts per 15 minutes per email
        // -------------------------------------------------------------------
        const ip =
          req.headers?.["x-forwarded-for"]?.toString() ??
          req.headers?.["x-real-ip"]?.toString() ??
          "unknown";

        const limitKey = `auth:${email}:${ip}`;
        const limit = await rateLimit(
          limitKey,
          Number(process.env.AUTH_MAX_ATTEMPTS ?? 5),
          Number(process.env.AUTH_LOCKOUT_DURATION ?? 900)
        );

        if (!limit.allowed) {
          const resetIn = Math.ceil((limit.resetAt - Date.now() / 1000) / 60);
          throw new Error(
            `Too many login attempts. Try again in ${resetIn} minute(s). — SERN is watching.`
          );
        }

        // -------------------------------------------------------------------
        // 3. Find user by email
        // -------------------------------------------------------------------
        const user = await db.user.findUnique({
          where: { email: email.toLowerCase().trim() },
          include: {
            labMember: {
              select: {
                id:           true,
                memberNumber: true,
                nickname:     true,
                title:        true,
                role:         true,
                avatarUrl:    true,
              },
            },
          },
        });

        if (!user || !user.passwordHash) {
          throw new Error("No Lab Member found with these credentials");
        }

        // -------------------------------------------------------------------
        // 4. Verify password
        // -------------------------------------------------------------------
        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          throw new Error("Invalid credentials — Access denied by SERN");
        }

        // -------------------------------------------------------------------
        // 5. Require Lab Member profile to exist
        // -------------------------------------------------------------------
        if (!user.labMember) {
          throw new Error(
            "Lab Member profile not found — contact the Mad Scientist"
          );
        }

        const { labMember } = user;

        // -------------------------------------------------------------------
        // 6. Cache the member profile for fast session lookups
        // -------------------------------------------------------------------
        await redis.setex(
          CacheKey.labMember(labMember.id),
          TTL.DAY,
          JSON.stringify({
            id:           labMember.id,
            memberNumber: labMember.memberNumber,
            nickname:     labMember.nickname,
            title:        labMember.title,
            role:         labMember.role,
            avatarUrl:    labMember.avatarUrl,
          })
        );

        // -------------------------------------------------------------------
        // 7. Update online status
        // -------------------------------------------------------------------
        await db.labMember.update({
          where: { id: labMember.id },
          data:  { isOnline: true, lastSeenAt: new Date() },
        });

        return {
          id:           user.id,
          email:        user.email,
          name:         user.name,
          image:        labMember.avatarUrl,
          memberId:     labMember.id,
          memberNumber: labMember.memberNumber,
          nickname:     labMember.nickname,
          title:        labMember.title,
          role:         labMember.role as "LAB_MEMBER" | "ADMIN" | "OBSERVER",
        };
      },
    }),
  ],

  // -------------------------------------------------------------------------
  // Callbacks
  // -------------------------------------------------------------------------
  callbacks: {
    /**
     * JWT callback — called when a token is created or updated.
     * Persists Lab Member data into the JWT.
     */
    async jwt({ token, user, trigger, session }) {
      // Initial sign-in — attach Lab Member data to token
      if (user) {
        token.id           = user.id;
        token.memberId     = user.memberId;
        token.memberNumber = user.memberNumber;
        token.nickname     = user.nickname;
        token.title        = user.title;
        token.role         = user.role;
      }

      // Session update (e.g. nickname or title change)
      if (trigger === "update" && session) {
        if (session.nickname) token.nickname = session.nickname as string;
        if (session.title)    token.title    = session.title as string;
        if (session.image)    token.picture  = session.image as string;
      }

      return token;
    },

    /**
     * Session callback — shapes the session object exposed to the client.
     */
    async session({ session, token }) {
      if (token) {
        session.user.id           = token.id;
        session.user.memberId     = token.memberId;
        session.user.memberNumber = token.memberNumber;
        session.user.nickname     = token.nickname;
        session.user.title        = token.title;
        session.user.role         = token.role;
        if (token.picture) {
          session.user.image = token.picture as string;
        }
      }
      return session;
    },

    /**
     * Redirect callback — always redirect to the Lab after sign-in.
     */
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/"))        return `${baseUrl}${url}`;
      if (url.startsWith(baseUrl))    return url;
      return `${baseUrl}/lab`;
    },
  },

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  events: {
    async signOut({ token }) {
      if (!token?.memberId) return;

      // Mark member as offline
      await db.labMember.update({
        where: { id: token.memberId as string },
        data:  { isOnline: false, lastSeenAt: new Date() },
      });

      // Invalidate cached profile
      await redis.del(CacheKey.labMember(token.memberId as string));

      console.info(
        `[Auth] Lab Member #${token.memberNumber} (${token.nickname}) signed out`
      );
    },

    async signIn({ user }) {
      console.info(
        `[Auth] Lab Member signed in: ${user.email} — El Psy Kongroo`
      );
    },
  },

  // -------------------------------------------------------------------------
  // Security
  // -------------------------------------------------------------------------
  secret: process.env.NEXTAUTH_SECRET,
  debug:  process.env.NODE_ENV === "development",
};

// ---------------------------------------------------------------------------
// Server-side session helper
// ---------------------------------------------------------------------------

/**
 * Get the current server-side session.
 * Use in Server Components, API Routes and Server Actions.
 *
 * @example
 * const session = await getSession();
 * if (!session) redirect("/auth");
 */
export async function getSession() {
  return getServerSession(authOptions);
}

/**
 * Get the authenticated Lab Member from the session.
 * Throws if not authenticated.
 */
export async function requireSession() {
  const session = await getSession();
  if (!session?.user) {
    throw new Error("Unauthorized — Lab access requires authentication");
  }
  return session;
}

/**
 * Check if the current user has admin role.
 */
export async function requireAdmin() {
  const session = await requireSession();
  if (session.user.role !== "ADMIN") {
    throw new Error(
      "Forbidden — Only the Mad Scientist has access to this area"
    );
  }
  return session;
}
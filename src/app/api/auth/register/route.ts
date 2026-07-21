// =============================================================================
// src/app/api/auth/register/route.ts
// Registration — New Lab Member Enrollment
// Validates input, checks member number availability,
// hashes password with bcrypt and creates User + LabMember in one transaction.
// El Psy Kongroo.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import bcrypt                        from "bcryptjs";
import { z }                         from "zod";

import { db }                        from "@/lib/db";
import { rateLimit }                 from "@/lib/redis";
import { REGEX, CANON_LAB_MEMBERS }  from "@/constants";
import type { ApiResponse }          from "@/types";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------

const registerSchema = z.object({
  email:        z.string().email("Invalid email format").max(255),
  password:     z
    .string()
    .min(8,  "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters"), // bcrypt limit
  nickname:     z
    .string()
    .min(3,  "Nickname must be at least 3 characters")
    .max(32, "Nickname must be at most 32 characters")
    .regex(REGEX.NICKNAME, "Nickname contains invalid characters"),
  memberNumber: z
    .number({ invalid_type_error: "Member number must be a number" })
    .int()
    .min(9,  "Numbers 001–008 are reserved for canon Lab Members")
    .max(99, "Member number must be between 009 and 099"),
  title:        z.string().min(2).max(60).optional(),
  catchphrase:  z.string().max(80).optional(),
  bio:          z.string().max(300).optional(),
});

// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    // 1. Rate limit — max 5 registrations per IP per hour
    const ip = (
      req.headers.get("x-forwarded-for") ??
      req.headers.get("x-real-ip")       ??
      "unknown"
    ).split(",")[0]!.trim();

    const limit = await rateLimit(`register:${ip}`, 5, 3_600);
    if (!limit.allowed) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Too many registration attempts. Try again later." },
        { status: 429 }
      );
    }

    // 2. Parse + validate body
    const body   = await req.json() as unknown;
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const firstError = parsed.error.errors[0];
      return NextResponse.json<ApiResponse>(
        { success: false, error: firstError?.message ?? "Invalid registration data" },
        { status: 400 }
      );
    }

    const { email, password, nickname, memberNumber, title, catchphrase, bio } = parsed.data;

    // 3. Check canon member number is not being used
    const isCanon = CANON_LAB_MEMBERS.some((m) => m.memberNumber === memberNumber);
    if (isCanon) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   `Member #${String(memberNumber).padStart(3, "0")} is reserved for a canon Lab Member.`,
        },
        { status: 409 }
      );
    }

    // 4. Check uniqueness (email, nickname, memberNumber) in one query
    const [existingEmail, existingNickname, existingNumber] = await Promise.all([
      db.user.findUnique({
        where:  { email: email.toLowerCase().trim() },
        select: { id: true },
      }),
      db.labMember.findUnique({
        where:  { nickname },
        select: { id: true },
      }),
      db.labMember.findUnique({
        where:  { memberNumber },
        select: { id: true },
      }),
    ]);

    if (existingEmail) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    if (existingNickname) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: `Nickname "${nickname}" is already taken in this timeline.` },
        { status: 409 }
      );
    }

    if (existingNumber) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error:   `Lab Member #${String(memberNumber).padStart(3, "0")} already exists.`,
        },
        { status: 409 }
      );
    }

    // 5. Hash password
    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 12);
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 6. Create User + LabMember in a transaction
    const { labMember } = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email:        email.toLowerCase().trim(),
          passwordHash,
          name:         nickname,
        },
      });

      const member = await tx.labMember.create({
        data: {
          userId:       user.id,
          memberNumber,
          nickname,
          title:        title       ?? "Lab Member",
          catchphrase:  catchphrase ?? null,
          bio:          bio         ?? null,
          role:         "LAB_MEMBER",
        },
        select: {
          id:           true,
          memberNumber: true,
          nickname:     true,
          title:        true,
          role:         true,
        },
      });

      return { user, labMember: member };
    });

    console.info(
      `[Register] New Lab Member enrolled: #${String(labMember.memberNumber).padStart(3, "0")} ${labMember.nickname}`
    );

    return NextResponse.json<ApiResponse<typeof labMember>>(
      {
        success: true,
        message: `Welcome to the Future Gadget Lab, ${labMember.nickname}. El Psy Kongroo.`,
        data:    labMember,
      },
      { status: 201 }
    );

  } catch (err) {
    console.error("[Register]", err);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Temporal anomaly during registration. Please try again." },
      { status: 500 }
    );
  }
}
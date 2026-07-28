// =============================================================================
// prisma/seed.ts
// Database Seed — Future Gadget Lab
// Seeds canon Lab Members, world lines, achievements, chat rooms
// and canon timeline events.
// El Psy Kongroo.
// =============================================================================

import { PrismaClient } from "@prisma/client";
import bcrypt           from "bcryptjs";

import {
  CANON_LAB_MEMBERS,
  WORLD_LINE_PRESETS,
  DEFAULT_CHAT_ROOMS,
  ACHIEVEMENTS,
  DIVERGENCE,
}                       from "../src/constants";

const db = new PrismaClient();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

function log(msg: string) {
  console.info(`[Seed] ${msg}`);
}

// ---------------------------------------------------------------------------
// Canon timeline events (seeded with the first world line)
// ---------------------------------------------------------------------------

const CANON_TIMELINE_EVENTS = [
  {
    title:       "IBN 5100 Discovered",
    description: "Okabe and Daru discover an IBN 5100 at the Akihabara Radio Kaikan building during the time travel conference.",
    eventDate:   new Date("2010-07-28T10:00:00"),
    isCanon:     true,
  },
  {
    title:       "First D-Mail Sent",
    description: "Okabe accidentally sends the first D-Mail — a text to Daru about Kurisu's death — triggering a world line shift.",
    eventDate:   new Date("2010-07-28T11:30:00"),
    isCanon:     true,
  },
  {
    title:       "Phone Microwave Completed",
    description: "Future Gadget #8 (Phone Microwave) is completed and demonstrated to send D-Mails to the past.",
    eventDate:   new Date("2010-07-31T15:00:00"),
    isCanon:     true,
  },
  {
    title:       "Divergence Meter Acquired",
    description: "Suzuha reveals the Divergence Meter, showing the current world line divergence value.",
    eventDate:   new Date("2010-08-03T09:00:00"),
    isCanon:     true,
  },
  {
    title:       "SERN Discovers the Lab",
    description: "SERN operatives locate the Future Gadget Lab. Time is running out for the Lab Members.",
    eventDate:   new Date("2010-08-13T22:00:00"),
    isCanon:     true,
  },
  {
    title:       "D-Mails Begin to be Recalled",
    description: "Okabe starts undoing D-Mails one by one to restore the original timeline and save Mayuri.",
    eventDate:   new Date("2010-08-20T14:00:00"),
    isCanon:     true,
  },
  {
    title:       "Operation Skuld Initiated",
    description: "Okabe devises Operation Skuld to reach the Steins;Gate world line without triggering SERN.",
    eventDate:   new Date("2010-08-21T10:00:00"),
    isCanon:     true,
  },
  {
    title:       "Steins;Gate Achieved",
    description: "The one true world line is reached. Everyone survives. El Psy Kongroo.",
    eventDate:   new Date("2010-08-21T19:30:00"),
    isCanon:     true,
  },
] as const;

// ---------------------------------------------------------------------------
// Main seed function
// ---------------------------------------------------------------------------

async function main() {
  log("Starting database seed — El Psy Kongroo");
  log("=========================================");

  // -------------------------------------------------------------------------
  // 1. World Lines
  // -------------------------------------------------------------------------
  log("Seeding world lines...");

  const worldLineMap = new Map<string, string>(); // name → id

  for (const preset of WORLD_LINE_PRESETS) {
    const existing = await db.worldLine.findUnique({
      where:  { divergenceValue: preset.divergence },
      select: { id: true, name: true },
    });

    if (existing) {
      log(`  ↳ World line "${existing.name}" already exists — skipping`);
      worldLineMap.set(preset.name, existing.id);
      continue;
    }

    const wl = await db.worldLine.create({
      data: {
        name:           preset.name,
        divergenceValue:preset.divergence,
        state:          preset.state,
        color:          preset.color,
        description:    preset.description,
      },
      select: { id: true, name: true },
    });

    worldLineMap.set(preset.name, wl.id);
    log(`  ✓ Created world line: ${wl.name} (${preset.divergence.toFixed(6)}%)`);
  }

  // Get the Alpha Attractor Field world line (primary)
  const primaryWorldLineId =
    worldLineMap.get("Alpha Attractor Field") ??
    (await db.worldLine.findFirst({
      where:  { state: "ACTIVE" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    }))?.id;

  if (!primaryWorldLineId) {
    throw new Error("No active world line found after seeding — temporal paradox");
  }

  // -------------------------------------------------------------------------
  // 2. Canon Timeline Events
  // -------------------------------------------------------------------------
  log("Seeding canon timeline events...");

  for (const event of CANON_TIMELINE_EVENTS) {
    const existing = await db.timelineEvent.findFirst({
      where:  { title: event.title, worldLineId: primaryWorldLineId },
      select: { id: true },
    });

    if (existing) {
      log(`  ↳ Event "${event.title}" already exists — skipping`);
      continue;
    }

    await db.timelineEvent.create({
      data: {
        ...event,
        worldLineId: primaryWorldLineId,
      },
    });

    log(`  ✓ Created event: ${event.title}`);
  }

  // -------------------------------------------------------------------------
  // 3. Canon Lab Members (anime cast)
  // -------------------------------------------------------------------------
  log("Seeding canon Lab Members...");

  // Admin password for canon members — should be changed in production
  const defaultPassword = process.env.CANON_MEMBER_PASSWORD ?? "ElPsyKongroo2010!";
  const passwordHash    = await hashPassword(defaultPassword);

  for (const member of CANON_LAB_MEMBERS) {
    const email = `member${String(member.memberNumber).padStart(3, "0")}@futuregadgetlab.jp`;

    const existingUser = await db.user.findUnique({
      where:  { email },
      select: { id: true },
    });

    if (existingUser) {
      log(`  ↳ Lab Member #${String(member.memberNumber).padStart(3, "0")} ${member.nickname} already exists — skipping`);
      continue;
    }

    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        name: member.nickname,
      },
    });

    await db.labMember.create({
      data: {
        userId:       user.id,
        memberNumber: member.memberNumber,
        nickname:     member.nickname,
        title:        member.title,
        catchphrase:  member.catchphrase,
        bio:          member.bio,
        role:         member.memberNumber === 1 ? "ADMIN" : "LAB_MEMBER",
        currentWorldLineId: primaryWorldLineId,
      },
    });

    log(`  ✓ Created Lab Member #${String(member.memberNumber).padStart(3, "0")}: ${member.nickname}`);
  }

  // -------------------------------------------------------------------------
  // 4. Achievements
  // -------------------------------------------------------------------------
  log("Seeding achievements...");

  for (const ach of ACHIEVEMENTS) {
    const existing = await db.achievement.findUnique({
      where:  { key: ach.key },
      select: { id: true },
    });

    if (existing) {
      log(`  ↳ Achievement "${ach.key}" already exists — skipping`);
      continue;
    }

    await db.achievement.create({
      data: {
        key:         ach.key,
        title:       ach.title,
        description: ach.description,
        category:    ach.category,
        icon:        ach.icon,
        points:      ach.points,
        isSecret:    ach.isSecret,
        isLegacy:    ach.isLegacy,
      },
    });

    log(`  ✓ Created achievement: ${ach.title} (${ach.points} XP)`);
  }

  // -------------------------------------------------------------------------
  // 5. Chat Rooms
  // -------------------------------------------------------------------------
  log("Seeding chat rooms...");

  for (const room of DEFAULT_CHAT_ROOMS) {
    const existing = await db.chatRoom.findUnique({
      where:  { name: room.name },
      select: { id: true },
    });

    if (existing) {
      log(`  ↳ Chat room "#${room.name}" already exists — skipping`);
      continue;
    }

    await db.chatRoom.create({
      data: {
        name:        room.name,
        description: room.description,
        isPrivate:   room.isPrivate,
        isSystem:    room.isSystem,
      },
    });

    log(`  ✓ Created chat room: #${room.name}`);
  }

  // -------------------------------------------------------------------------
  // 6. Seed system messages in main chat room
  // -------------------------------------------------------------------------
  log("Seeding system messages...");

  const labRoom = await db.chatRoom.findUnique({
    where:  { name: "Future Gadget Lab" },
    select: { id: true },
  });

  const okabeLabMember = await db.labMember.findUnique({
    where:  { memberNumber: 1 },
    select: { id: true },
  });

  if (labRoom && okabeLabMember) {
    const existing = await db.chatMessage.findFirst({
      where:   { roomId: labRoom.id, type: "SYSTEM" },
      select:  { id: true },
    });

    if (!existing) {
      await db.chatMessage.createMany({
        data: [
          {
            content:         "Future Gadget Lab communication channel initialized.",
            type:            "SYSTEM",
            authorId:        okabeLabMember.id,
            roomId:          labRoom.id,
            divergenceAtSend: DIVERGENCE.INITIAL,
          },
          {
            content:         `Current world line divergence: ${DIVERGENCE.INITIAL.toFixed(6)}%`,
            type:            "DIVERGENCE",
            authorId:        okabeLabMember.id,
            roomId:          labRoom.id,
            divergenceAtSend: DIVERGENCE.INITIAL,
          },
          {
            content:         "El Psy Kongroo. — Hououin Kyouma",
            type:            "TEXT",
            authorId:        okabeLabMember.id,
            roomId:          labRoom.id,
            divergenceAtSend: DIVERGENCE.INITIAL,
          },
        ],
      });
      log("  ✓ Seeded system messages in Future Gadget Lab");
    }
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  const [
    worldLineCount,
    memberCount,
    achievementCount,
    roomCount,
    eventCount,
  ] = await Promise.all([
    db.worldLine.count(),
    db.labMember.count(),
    db.achievement.count(),
    db.chatRoom.count(),
    db.timelineEvent.count(),
  ]);

  log("=========================================");
  log("Seed complete — Future Gadget Lab online");
  log(`  World Lines:  ${worldLineCount}`);
  log(`  Lab Members:  ${memberCount}`);
  log(`  Achievements: ${achievementCount}`);
  log(`  Chat Rooms:   ${roomCount}`);
  log(`  Timeline Evts:${eventCount}`);
  log("El Psy Kongroo. ✦");
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

main()
  .catch((err) => {
    console.error("[Seed] Fatal error:", err);
    process.exit(1);
  })
  .finally(() => {
    void db.$disconnect();
  });
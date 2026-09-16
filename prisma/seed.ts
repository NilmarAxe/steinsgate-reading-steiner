// =============================================================================
// prisma/seed.ts — Simplified seed for Windows compatibility
// El Psy Kongroo.
// =============================================================================

const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const db = new PrismaClient();

async function main() {
  console.info("[Seed] Starting — El Psy Kongroo");

  const worldLines = [
    { name: "Alpha Attractor Field", divergenceValue: 0.571024, state: "ACTIVE",      color: "#00ff00", description: "The primary world line where the story begins." },
    { name: "Steins;Gate World Line", divergenceValue: 1.048596, state: "STEINS_GATE", color: "#ffcc00", description: "The one true world line. Everyone survives." },
    { name: "Beta Attractor Field",  divergenceValue: 1.130205, state: "CONVERGENT",  color: "#c8102e", description: "SERN dominates." },
    { name: "Mayuri Survival Line",  divergenceValue: 0.456914, state: "COLLAPSED",   color: "#3b82f6", description: "Mayuri survives, but at a great cost." },
  ];

  let primaryWorldLineId = "";

  for (const wl of worldLines) {
    const existing = await db.worldLine.findUnique({ where: { divergenceValue: wl.divergenceValue } });
    if (existing) { if (wl.state === "ACTIVE") primaryWorldLineId = existing.id; continue; }
    const created = await db.worldLine.create({ data: wl });
    if (wl.state === "ACTIVE") primaryWorldLineId = created.id;
    console.info(`  ✓ World line: ${wl.name}`);
  }

  const members = [
    { number: 1, nickname: "Hououin Kyouma",  title: "Mad Scientist",          catchphrase: "El Psy Kongroo",           role: "ADMIN" },
    { number: 2, nickname: "Shiina Mayuri",   title: "Lab Member",             catchphrase: "Tutturu~",                 role: "LAB_MEMBER" },
    { number: 3, nickname: "Itaru Hashida",   title: "Super Hacker",           catchphrase: "Hacking to the Gate",      role: "LAB_MEMBER" },
    { number: 4, nickname: "Makise Kurisu",   title: "Neuroscience Researcher", catchphrase: "I'm not your assistant!", role: "LAB_MEMBER" },
    { number: 5, nickname: "Kiryuu Moeka",    title: "Part-time Member",       catchphrase: "...",                      role: "LAB_MEMBER" },
    { number: 6, nickname: "Amane Suzuha",    title: "Temporal Agent",         catchphrase: "I am a time traveler.",    role: "LAB_MEMBER" },
    { number: 7, nickname: "Urushibara Ruka", title: "Shrine Maiden",          catchphrase: "Okabe-san...",             role: "LAB_MEMBER" },
    { number: 8, nickname: "Faris NyanNyan",  title: "Maid Cafe Queen",        catchphrase: "Nyan nyan~",               role: "LAB_MEMBER" },
  ];

  const passwordHash = await bcrypt.hash("ElPsyKongroo2010!", 12);

  for (const m of members) {
    const email = `member${String(m.number).padStart(3, "0")}@futuregadgetlab.jp`;
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) { console.info(`  ↳ Member #${String(m.number).padStart(3, "0")} exists`); continue; }
    const user = await db.user.create({ data: { email, passwordHash, name: m.nickname } });
    await db.labMember.create({ data: { userId: user.id, memberNumber: m.number, nickname: m.nickname, title: m.title, catchphrase: m.catchphrase, role: m.role, currentWorldLineId: primaryWorldLineId || null } });
    console.info(`  ✓ Member #${String(m.number).padStart(3, "0")}: ${m.nickname}`);
  }

  const achievements = [
    { key: "FIRST_DMAIL",           title: "First Temporal Transmission", description: "Send your first D-Mail.",       category: "DMAIL",       icon: "mail",           points: 10,  isSecret: false, isLegacy: false },
    { key: "DMAIL_10",              title: "Prolific Sender",             description: "Send 10 D-Mails.",              category: "DMAIL",       icon: "mail",           points: 25,  isSecret: false, isLegacy: false },
    { key: "DMAIL_RECALL",          title: "Reading Steiner Activated",   description: "Recall a D-Mail.",              category: "DMAIL",       icon: "rotate-ccw",     points: 30,  isSecret: false, isLegacy: true  },
    { key: "DMAIL_ENCRYPTED",       title: "SERN-Proof",                  description: "Send an encrypted D-Mail.",     category: "DMAIL",       icon: "lock",           points: 20,  isSecret: false, isLegacy: false },
    { key: "FIRST_DIVERGENCE",      title: "Divergence Detected",         description: "Witness your first divergence.",category: "WORLDLINE",   icon: "activity",       points: 15,  isSecret: false, isLegacy: false },
    { key: "STEINS_GATE_REACHED",   title: "El Psy Kongroo",              description: "Reach the Steins;Gate line.",   category: "WORLDLINE",   icon: "star",           points: 100, isSecret: true,  isLegacy: true  },
    { key: "BETA_ATTRACTOR",        title: "SERN Dominates",              description: "Cross the 1.000000 threshold.", category: "WORLDLINE",   icon: "alert-triangle", points: 40,  isSecret: false, isLegacy: true  },
    { key: "WORLDLINES_5",          title: "Timeline Traveller",          description: "Visit 5 world lines.",          category: "WORLDLINE",   icon: "git-branch",     points: 35,  isSecret: false, isLegacy: false },
    { key: "FIRST_MESSAGE",         title: "Lab Chatter",                 description: "Send your first message.",      category: "SOCIAL",      icon: "message-square", points: 5,   isSecret: false, isLegacy: false },
    { key: "MESSAGES_100",          title: "Okabe-Level Monologuer",      description: "Send 100 messages.",            category: "SOCIAL",      icon: "message-circle", points: 20,  isSecret: false, isLegacy: false },
    { key: "MICROWAVE_ACTIVATED",   title: "Future Gadget 8",             description: "Use the Phone Microwave.",      category: "EXPLORATION", icon: "zap",            points: 15,  isSecret: false, isLegacy: true  },
    { key: "SERN_TERMINAL_UNLOCKED",title: "Organisation Infiltrated",    description: "Unlock the SERN Terminal.",     category: "EXPLORATION", icon: "terminal",       points: 50,  isSecret: true,  isLegacy: true  },
    { key: "READING_STEINER",       title: "Reading Steiner",             description: "Experience 10 world line shifts.", category: "LEGEND",  icon: "eye",            points: 200, isSecret: true,  isLegacy: true  },
  ];

  for (const ach of achievements) {
    const existing = await db.achievement.findUnique({ where: { key: ach.key } });
    if (existing) continue;
    await db.achievement.create({ data: ach });
    console.info(`  ✓ Achievement: ${ach.title}`);
  }

  const rooms = [
    { name: "Future Gadget Lab", description: "Main Lab channel.",       isPrivate: false, isSystem: true },
    { name: "SERN Terminal",     description: "Encrypted SERN channel.", isPrivate: true,  isSystem: true },
    { name: "D-Mail Lounge",     description: "D-Mail discussion.",      isPrivate: false, isSystem: true },
  ];

  for (const room of rooms) {
    const existing = await db.chatRoom.findUnique({ where: { name: room.name } });
    if (existing) continue;
    await db.chatRoom.create({ data: room });
    console.info(`  ✓ Chat room: #${room.name}`);
  }

  const [wlCount, memberCount, achCount, roomCount] = await Promise.all([
    db.worldLine.count(), db.labMember.count(), db.achievement.count(), db.chatRoom.count(),
  ]);

  console.info("\n[Seed] Complete!");
  console.info(`  World Lines:  ${wlCount}`);
  console.info(`  Lab Members:  ${memberCount}`);
  console.info(`  Achievements: ${achCount}`);
  console.info(`  Chat Rooms:   ${roomCount}`);
  console.info("[Seed] El Psy Kongroo. ✦");
}

main()
  .catch((err) => { console.error("[Seed] Error:", err); process.exit(1); })
  .finally(() => db.$disconnect());
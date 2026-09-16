// =============================================================================
// src/constants/index.ts
// Global constants for the Future Gadget Lab.
// All magic numbers, canonical values and configuration live here.
// El Psy Kongroo.
// =============================================================================

import type {
  Achievement,
  AchievementCategory,
  CRTEffectConfig,
  DivergenceLabel,
  SoundConfig,
  WorldLineState,
} from "@/types";

// ---------------------------------------------------------------------------
// App metadata
// ---------------------------------------------------------------------------

export const APP = {
  NAME:        "Steins;Gate: Reading Steiner",
  VERSION:     "0.1.0",
  LAB_NAME:    "Future Gadget Lab",
  LAB_NUMBER:  "#8",
  CODENAME:    "Future Gadget Lab #8",
  DESCRIPTION: "An immersive simulation of the Future Gadget Lab — D-Mails, World Lines and the Reading Steiner.",
  AUTHOR:      "Okabe Rintaro / Hououin Kyouma",
  REPOSITORY:  "https://github.com/nilmar/steinsgate-reading-steiner",
} as const;

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export const ROUTES = {
  HOME:       "/",
  AUTH:       "/auth",
  LAB:        "/lab",
  DMAIL:      "/lab/dmail",
  WORLDLINES: "/lab/worldlines",
  CHAT:       "/lab/chat",
  MICROWAVE:  "/lab/microwave",
  TERMINAL:   "/lab/terminal",
  TIMELINE:   "/lab/timeline",
  PROFILE:    "/lab/profile",
} as const;

export const API_ROUTES = {
  AUTH:          "/api/auth",
  DMAIL:         "/api/dmail",
  DMAIL_BY_ID:   (id: string) => `/api/dmail/${id}`,
  WORLDLINES:    "/api/worldlines",
  WORLDLINE_BY_ID: (id: string) => `/api/worldlines/${id}`,
  MEMBERS:       "/api/members",
  MEMBER_BY_ID:  (id: string) => `/api/members/${id}`,
  CHAT_ROOMS:    "/api/chat/rooms",
  CHAT_MESSAGES: (roomId: string) => `/api/chat/rooms/${roomId}/messages`,
  ACHIEVEMENTS:  "/api/achievements",
  NOTIFICATIONS: "/api/notifications",
  DIVERGENCE:    "/api/divergence",
  STATUS:        "/api/status",
} as const;

// ---------------------------------------------------------------------------
// Divergence values — canonical Steins;Gate world lines
// ---------------------------------------------------------------------------

export const DIVERGENCE = {
  /** Attractor Field boundary — SERN-dominated world lines */
  ALPHA_LOWER:   0.000000,
  ALPHA_UPPER:   0.999999,

  /** Beta Attractor — above 1.000000 (SERN wins) */
  BETA_LOWER:    1.000001,

  /** The sacred Steins;Gate world line */
  STEINS_GATE:   1.048596,

  /** Starting world line (anime opening) */
  INITIAL:       0.571024,

  /** Divergence where Mayuri survives in Alpha */
  MAYURI_SURVIVES: 0.456914,

  /** Divergence of the original SERN dystopia */
  SERN_DYSTOPIA: 0.000000,

  /** Minimum shift per D-Mail */
  MIN_SHIFT:     0.000001,

  /** Default shift per D-Mail send */
  DEFAULT_SHIFT: 0.000337,

  /** Maximum allowed divergence value */
  MAX:           9.999999,

  /** Precision — decimal places shown on the meter */
  PRECISION:     6,
} as const;

/** Get the attractor label for a given divergence value */
export function getDivergenceLabel(value: number): DivergenceLabel {
  if (Math.abs(value - DIVERGENCE.STEINS_GATE) < 0.000001) return "STEINS_GATE";
  if (value >= DIVERGENCE.BETA_LOWER)                       return "BETA_ATTRACTOR";
  if (value <= DIVERGENCE.ALPHA_UPPER)                      return "ALPHA_ATTRACTOR";
  return "DIVERGENCE_POINT";
}

/** Get the hex color for a given divergence value */
export function getDivergenceColor(value: number): string {
  const label = getDivergenceLabel(value);
  return DIVERGENCE_COLORS[label];
}

export const DIVERGENCE_COLORS: Record<DivergenceLabel, string> = {
  ALPHA_ATTRACTOR: "#00ff00", // CRT green — Alpha timeline
  BETA_ATTRACTOR:  "#c8102e", // SERN red  — Beta timeline
  STEINS_GATE:     "#ffcc00", // Amber gold — The one true world line
  DIVERGENCE_POINT:"#3b82f6", // Blue       — In-between state
} as const;

// ---------------------------------------------------------------------------
// Canonical Lab Members (anime cast — pre-seeded in DB)
// ---------------------------------------------------------------------------

export const CANON_LAB_MEMBERS = [
  {
    memberNumber: 1,
    nickname:     "Hououin Kyouma",
    title:        "Mad Scientist",
    catchphrase:  "El Psy Kongroo",
    bio:          "The self-proclaimed mad scientist and leader of the Future Gadget Lab. Real name: Okabe Rintaro.",
  },
  {
    memberNumber: 2,
    nickname:     "Shiina Mayuri",
    title:        "Lab Member",
    catchphrase:  "Tutturu~",
    bio:          "Childhood friend of Okabe. Gentle soul of the Lab.",
  },
  {
    memberNumber: 3,
    nickname:     "Itaru Hashida",
    title:        "Super Hacker",
    catchphrase:  "Hacking to the Gate",
    bio:          "Genius programmer and otaku. Known as Daru.",
  },
  {
    memberNumber: 4,
    nickname:     "Makise Kurisu",
    title:        "Neuroscience Researcher",
    catchphrase:  "I'm not your assistant!",
    bio:          "Prodigious neuroscientist from Victor Qondria University.",
  },
  {
    memberNumber: 5,
    nickname:     "Kiryuu Moeka",
    title:        "Part-time Member",
    catchphrase:  "...",
    bio:          "Freelance editor who communicates primarily through her phone.",
  },
  {
    memberNumber: 6,
    nickname:     "Amane Suzuha",
    title:        "Temporal Agent",
    catchphrase:  "I am a time traveler.",
    bio:          "Part-time warrior from the future. John Titor.",
  },
  {
    memberNumber: 7,
    nickname:     "Urushibara Ruka",
    title:        "Shrine Maiden",
    catchphrase:  "Okabe-san...",
    bio:          "Delicate and kind assistant at Yanabayashi Shrine.",
  },
  {
    memberNumber: 8,
    nickname:     "Faris NyanNyan",
    title:        "Maid Café Queen",
    catchphrase:  "Nyan nyan~",
    bio:          "Famous maid at MayQueen NyanNyan. Real name: Akiha Rumiho.",
  },
] as const;

// ---------------------------------------------------------------------------
// World Line presets
// ---------------------------------------------------------------------------

export const WORLD_LINE_PRESETS: {
  name:       string;
  divergence: number;
  state:      WorldLineState;
  color:      string;
  description: string;
}[] = [
  {
    name:       "Alpha Attractor Field",
    divergence: DIVERGENCE.INITIAL,
    state:      "ACTIVE",
    color:      "#00ff00",
    description: "The primary world line where the story begins. SERN completes the Large Hadron Collider and achieves time travel.",
  },
  {
    name:       "Steins;Gate World Line",
    divergence: DIVERGENCE.STEINS_GATE,
    state:      "STEINS_GATE",
    color:      "#ffcc00",
    description: "The one true world line — the only future where everyone survives. Divergence: 1.048596%.",
  },
  {
    name:       "Beta Attractor Field",
    divergence: 1.130205,
    state:      "CONVERGENT",
    color:      "#c8102e",
    description: "SERN dominates. The dystopian future controlled by the organisation.",
  },
  {
    name:       "Mayuri Survival Line",
    divergence: DIVERGENCE.MAYURI_SURVIVES,
    state:      "COLLAPSED",
    color:      "#3b82f6",
    description: "A world line where Mayuri survives, but at a great cost.",
  },
] as const;

// ---------------------------------------------------------------------------
// Chat rooms (pre-seeded)
// ---------------------------------------------------------------------------

export const DEFAULT_CHAT_ROOMS = [
  {
    name:        "Future Gadget Lab",
    description: "Main communication channel of the Future Gadget Lab. Absolutely not monitored by SERN.",
    isPrivate:   false,
    isSystem:    true,
  },
  {
    name:        "SERN Terminal",
    description: "Encrypted channel. Access requires SERN clearance.",
    isPrivate:   true,
    isSystem:    true,
  },
  {
    name:        "D-Mail Lounge",
    description: "Discussion around temporal mail transmissions.",
    isPrivate:   false,
    isSystem:    true,
  },
] as const;

// ---------------------------------------------------------------------------
// Achievements (pre-seeded)
// ---------------------------------------------------------------------------

export const ACHIEVEMENTS: Omit<Achievement, "id">[] = [
  // D-Mail
  {
    key:         "FIRST_DMAIL",
    title:       "First Temporal Transmission",
    description: "Send your first D-Mail into the past.",
    category:    "DMAIL" as AchievementCategory,
    icon:        "mail",
    points:      10,
    isSecret:    false,
    isLegacy:    false,
  },
  {
    key:         "DMAIL_10",
    title:       "Prolific Sender",
    description: "Send 10 D-Mails across timelines.",
    category:    "DMAIL" as AchievementCategory,
    icon:        "mail-stack",
    points:      25,
    isSecret:    false,
    isLegacy:    false,
  },
  {
    key:         "DMAIL_RECALL",
    title:       "Reading Steiner Activated",
    description: "Recall a D-Mail and witness a world line shift.",
    category:    "DMAIL" as AchievementCategory,
    icon:        "rotate-ccw",
    points:      30,
    isSecret:    false,
    isLegacy:    true,
  },
  {
    key:         "DMAIL_ENCRYPTED",
    title:       "SERN-Proof",
    description: "Send an encrypted D-Mail that evades SERN detection.",
    category:    "DMAIL" as AchievementCategory,
    icon:        "lock",
    points:      20,
    isSecret:    false,
    isLegacy:    false,
  },

  // World Line
  {
    key:         "FIRST_DIVERGENCE",
    title:       "Divergence Detected",
    description: "Witness your first world line divergence.",
    category:    "WORLDLINE" as AchievementCategory,
    icon:        "activity",
    points:      15,
    isSecret:    false,
    isLegacy:    false,
  },
  {
    key:         "STEINS_GATE_REACHED",
    title:       "El Psy Kongroo",
    description: "Reach the Steins;Gate world line — divergence 1.048596%.",
    category:    "WORLDLINE" as AchievementCategory,
    icon:        "star",
    points:      100,
    isSecret:    true,
    isLegacy:    true,
  },
  {
    key:         "BETA_ATTRACTOR",
    title:       "SERN Dominates",
    description: "Cross the 1.000000 threshold into the Beta Attractor Field.",
    category:    "WORLDLINE" as AchievementCategory,
    icon:        "alert-triangle",
    points:      40,
    isSecret:    false,
    isLegacy:    true,
  },
  {
    key:         "WORLDLINES_5",
    title:       "Timeline Traveller",
    description: "Visit 5 different world lines.",
    category:    "WORLDLINE" as AchievementCategory,
    icon:        "git-branch",
    points:      35,
    isSecret:    false,
    isLegacy:    false,
  },

  // Social
  {
    key:         "FIRST_MESSAGE",
    title:       "Lab Chatter",
    description: "Send your first message in the Future Gadget Lab chat.",
    category:    "SOCIAL" as AchievementCategory,
    icon:        "message-square",
    points:      5,
    isSecret:    false,
    isLegacy:    false,
  },
  {
    key:         "MESSAGES_100",
    title:       "Okabe-Level Monologuer",
    description: "Send 100 messages in the Lab.",
    category:    "SOCIAL" as AchievementCategory,
    icon:        "message-circle",
    points:      20,
    isSecret:    false,
    isLegacy:    false,
  },

  // Exploration
  {
    key:         "MICROWAVE_ACTIVATED",
    title:       "Future Gadget #8",
    description: "Use the Phone Microwave Simulator for the first time.",
    category:    "EXPLORATION" as AchievementCategory,
    icon:        "zap",
    points:      15,
    isSecret:    false,
    isLegacy:    true,
  },
  {
    key:         "SERN_TERMINAL_UNLOCKED",
    title:       "Organisation Infiltrated",
    description: "Unlock and access the SERN Terminal.",
    category:    "EXPLORATION" as AchievementCategory,
    icon:        "terminal",
    points:      50,
    isSecret:    true,
    isLegacy:    true,
  },

  // Legend
  {
    key:         "READING_STEINER",
    title:       "Reading Steiner",
    description: "Experience 10 world line shifts and retain your memories across all of them.",
    category:    "LEGEND" as AchievementCategory,
    icon:        "eye",
    points:      200,
    isSecret:    true,
    isLegacy:    true,
  },
] as const;

// ---------------------------------------------------------------------------
// CRT Effect defaults
// ---------------------------------------------------------------------------

export const DEFAULT_CRT_CONFIG: CRTEffectConfig = {
  scanlines:  true,
  flicker:    true,
  glitch:     false,
  vignette:   true,
  curvature:  false,
  intensity:  0.6,
} as const;

// ---------------------------------------------------------------------------
// Sound defaults
// ---------------------------------------------------------------------------

export const DEFAULT_SOUND_CONFIG: SoundConfig = {
  enabled:          true,
  volume:           0.7,
  dMailSend:        true,
  dMailReceive:     true,
  divergenceShift:  true,
  sernAlert:        true,
  ambientLab:       false,
} as const;

// ---------------------------------------------------------------------------
// Sound file paths (served from /public/sounds/)
// ---------------------------------------------------------------------------

export const SOUNDS = {
  DMAIL_SEND:       "/sounds/dmail-send.mp3",
  DMAIL_RECEIVE:    "/sounds/dmail-receive.mp3",
  DIVERGENCE_SHIFT: "/sounds/divergence-shift.mp3",
  SERN_ALERT:       "/sounds/sern-alert.mp3",
  LAB_AMBIENT:      "/sounds/lab-ambient.mp3",
  CRT_FLICKER:      "/sounds/crt-flicker.mp3",
  MICROWAVE_HUM:    "/sounds/microwave-hum.mp3",
  MICROWAVE_DING:   "/sounds/microwave-ding.mp3",
  TERMINAL_BEEP:    "/sounds/terminal-beep.mp3",
  EL_PSY_KONGROO:   "/sounds/el-psy-kongroo.mp3",
  TUTTURU:          "/sounds/tutturu.mp3",
} as const;

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export const PAGINATION = {
  DEFAULT_PAGE:      1,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE:     100,
} as const;

// ---------------------------------------------------------------------------
// Rate limits (mirrors .env.example defaults)
// ---------------------------------------------------------------------------

export const RATE_LIMITS = {
  DMAIL_PER_HOUR:       10,
  CHAT_PER_MINUTE:      30,
  AUTH_MAX_ATTEMPTS:    5,
  AUTH_LOCKOUT_SECONDS: 900,
} as const;

// ---------------------------------------------------------------------------
// SERN Terminal — known commands
// ---------------------------------------------------------------------------

export const TERMINAL_COMMANDS = [
  "help",
  "whoami",
  "ls",
  "cat",
  "access sern",
  "decrypt",
  "ping ibm5100",
  "sudo make time-machine",
  "divergence",
  "worldline",
  "clear",
  "exit",
] as const;

export type TerminalCommandName = (typeof TERMINAL_COMMANDS)[number];

// ---------------------------------------------------------------------------
// Microwave simulation timing (ms)
// ---------------------------------------------------------------------------

export const MICROWAVE = {
  HEAT_DURATION:  3_000,  // 3s of heating animation
  SEND_DURATION:  2_000,  // 2s of transmission animation
  COOLDOWN:       5_000,  // 5s before next send is allowed
  GEL_BANANA_REQUIRED: true,
} as const;

// ---------------------------------------------------------------------------
// Regex patterns
// ---------------------------------------------------------------------------

export const REGEX = {
  NICKNAME:    /^[a-zA-Z0-9_\-. ]{3,32}$/,
  EMAIL:       /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  DIVERGENCE:  /^\d+\.\d{6}$/,
  HEX_COLOR:   /^#[0-9A-Fa-f]{6}$/,
} as const;
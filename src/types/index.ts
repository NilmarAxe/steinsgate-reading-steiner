// =============================================================================
// src/types/index.ts
// Global TypeScript types, interfaces and utility types for the
// Future Gadget Lab. Shared across client, server and API layers.
// El Psy Kongroo.
// =============================================================================

// ---------------------------------------------------------------------------
// Utility types
// ---------------------------------------------------------------------------

/** Make specific keys of T optional */
export type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/** Make specific keys of T required */
export type RequiredBy<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;

/** Recursively make all properties optional */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/** Extract the resolved type of a Promise */
export type Awaited<T> = T extends Promise<infer U> ? U : T;

/** Paginated API response wrapper */
export interface PaginatedResponse<T> {
  data:       T[];
  total:      number;
  page:       number;
  pageSize:   number;
  totalPages: number;
  hasNext:    boolean;
  hasPrev:    boolean;
}

/** Standard API response envelope */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?:   T;
  error?:  string;
  message?: string;
}

/** API error shape */
export interface ApiError {
  code:    string;
  message: string;
  details?: Record<string, string[]>;
}

// ---------------------------------------------------------------------------
// Enums (mirrored from Prisma — safe for client-side use)
// ---------------------------------------------------------------------------

export type Role = "LAB_MEMBER" | "ADMIN" | "OBSERVER";

export type DMailStatus =
  | "PENDING"
  | "SENT"
  | "RECEIVED"
  | "FAILED"
  | "RECALLED";

export type WorldLineState =
  | "ACTIVE"
  | "DIVERGED"
  | "COLLAPSED"
  | "CONVERGENT"
  | "STEINS_GATE";

export type AchievementCategory =
  | "DMAIL"
  | "WORLDLINE"
  | "SOCIAL"
  | "EXPLORATION"
  | "TEMPORAL"
  | "LEGEND";

export type MessageType =
  | "TEXT"
  | "SYSTEM"
  | "DMAIL"
  | "DIVERGENCE"
  | "ALERT";

// ---------------------------------------------------------------------------
// Lab Member
// ---------------------------------------------------------------------------

export interface LabMemberProfile {
  id:                   string;
  userId:               string;
  memberNumber:         number;
  nickname:             string;
  title:                string;
  bio:                  string | null;
  catchphrase:          string | null;
  avatarUrl:            string | null;
  role:                 Role;
  divergenceExperience: number;
  dMailsSent:           number;
  dMailsReceived:       number;
  worldLinesVisited:    number;
  readingSteinerCount:  number;
  isOnline:             boolean;
  lastSeenAt:           string | null;
  joinedAt:             string;
}

export interface LabMemberSummary {
  id:           string;
  memberNumber: number;
  nickname:     string;
  title:        string;
  avatarUrl:    string | null;
  isOnline:     boolean;
  role:         Role;
}

export interface CreateLabMemberInput {
  email:        string;
  password:     string;
  nickname:     string;
  memberNumber: number;
  title?:       string;
  bio?:         string;
  catchphrase?: string;
}

export interface UpdateLabMemberInput {
  nickname?:    string;
  title?:       string;
  bio?:         string;
  catchphrase?: string;
  avatarUrl?:   string;
}

// ---------------------------------------------------------------------------
// D-Mail
// ---------------------------------------------------------------------------

export interface DMail {
  id:              string;
  subject:         string;
  content:         string;
  status:          DMailStatus;
  sentAt:          string | null;
  deliveredAt:     string | null;
  targetTimestamp: string | null;
  divergenceShift: number;
  isEncrypted:     boolean;
  selfDestructs:   boolean;
  destructAt:      string | null;
  senderId:        string;
  sender:          LabMemberSummary;
  recipientId:     string | null;
  recipient:       LabMemberSummary | null;
  worldLineId:     string;
  recalledById:    string | null;
  createdAt:       string;
  updatedAt:       string;
}

export interface DMailSummary {
  id:              string;
  subject:         string;
  status:          DMailStatus;
  divergenceShift: number;
  sender:          LabMemberSummary;
  recipient:       LabMemberSummary | null;
  sentAt:          string | null;
  createdAt:       string;
}

export interface SendDMailInput {
  subject:         string;
  content:         string;
  recipientId?:    string;
  targetTimestamp?: string;
  isEncrypted?:    boolean;
  selfDestructs?:  boolean;
  destructAt?:     string;
}

export interface DMailFilters {
  status?:    DMailStatus;
  senderId?:  string;
  recipientId?: string;
  worldLineId?: string;
  page?:      number;
  pageSize?:  number;
}

// ---------------------------------------------------------------------------
// World Lines
// ---------------------------------------------------------------------------

export interface WorldLine {
  id:              string;
  name:            string;
  divergenceValue: number;
  state:           WorldLineState;
  description:     string | null;
  color:           string;
  parentWorldLineId: string | null;
  triggerDMailId:  string | null;
  dMailCount:      number;
  memberCount:     number;
  createdAt:       string;
  updatedAt:       string;
  collapsedAt:     string | null;
}

export interface WorldLineNode extends WorldLine {
  children:    WorldLineNode[];
  depth:       number;
  isCurrentLine: boolean;
}

export interface WorldLineGraph {
  nodes: WorldLineNode[];
  edges: WorldLineEdge[];
  currentDivergence: number;
}

export interface WorldLineEdge {
  id:           string;
  source:       string; // WorldLine id
  target:       string; // WorldLine id
  triggerDMailId: string | null;
  label?:       string;
}

export interface TimelineEvent {
  id:          string;
  title:       string;
  description: string;
  eventDate:   string;
  isCanon:     boolean;
  worldLineId: string;
  createdAt:   string;
}

// ---------------------------------------------------------------------------
// Divergence Meter
// ---------------------------------------------------------------------------

export interface DivergenceReading {
  value:     number;
  formatted: string;          // "1.048596"
  label:     DivergenceLabel;
  color:     string;          // Hex color for UI
  isAttractor: boolean;
}

export type DivergenceLabel =
  | "ALPHA_ATTRACTOR"    // 0.000000 – 0.999999
  | "BETA_ATTRACTOR"     // Above 1.000000 (SERN dominates)
  | "STEINS_GATE"        // Exactly 1.048596
  | "DIVERGENCE_POINT";  // Transitional values

export interface DivergenceHistory {
  value:     number;
  delta:     number;
  timestamp: string;
  triggeredBy?: {
    memberId:  string;
    nickname:  string;
    dmailId:   string;
  };
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export interface ChatRoom {
  id:          string;
  name:        string;
  description: string | null;
  isPrivate:   boolean;
  isSystem:    boolean;
  createdAt:   string;
}

export interface ChatMessage {
  id:               string;
  content:          string;
  type:             MessageType;
  isDeleted:        boolean;
  divergenceAtSend: number | null;
  authorId:         string;
  author:           LabMemberSummary;
  roomId:           string;
  replyToId:        string | null;
  replyTo:          ChatMessage | null;
  createdAt:        string;
  editedAt:         string | null;
}

export interface SendMessageInput {
  content:    string;
  roomId:     string;
  replyToId?: string;
  type?:      MessageType;
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export interface Achievement {
  id:          string;
  key:         string;
  title:       string;
  description: string;
  category:    AchievementCategory;
  icon:        string;
  points:      number;
  isSecret:    boolean;
  isLegacy:    boolean;
}

export interface MemberAchievement {
  id:          string;
  unlockedAt:  string;
  memberId:    string;
  achievement: Achievement;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export interface Notification {
  id:        string;
  title:     string;
  message:   string;
  type:      MessageType;
  isRead:    boolean;
  actionUrl: string | null;
  memberId:  string;
  createdAt: string;
  readAt:    string | null;
}

// ---------------------------------------------------------------------------
// SERN Terminal
// ---------------------------------------------------------------------------

export interface TerminalCommand {
  input:     string;
  output:    string;
  isSuccess: boolean;
  timestamp: string;
}

export interface TerminalSession {
  memberId:    string | null;
  isUnlocked:  boolean;
  commands:    TerminalCommand[];
  startedAt:   string;
}

// ---------------------------------------------------------------------------
// Phone Microwave Simulator
// ---------------------------------------------------------------------------

export interface MicrowaveSimulation {
  targetTime:   string;          // HH:MM:SS format
  targetDate:   string;          // ISO date
  gelBanana:    boolean;         // Required ingredient
  divergenceShift: number;       // Estimated shift on send
  status:       "IDLE" | "HEATING" | "SENDING" | "SUCCESS" | "FAILED";
  progress:     number;          // 0-100
}

// ---------------------------------------------------------------------------
// UI / Theme
// ---------------------------------------------------------------------------

export type Theme = "dark" | "crt" | "sern";

export interface CRTEffectConfig {
  scanlines:  boolean;
  flicker:    boolean;
  glitch:     boolean;
  vignette:   boolean;
  curvature:  boolean;
  intensity:  number; // 0-1
}

export interface SoundConfig {
  enabled:       boolean;
  volume:        number; // 0-1
  dMailSend:     boolean;
  dMailReceive:  boolean;
  divergenceShift: boolean;
  sernAlert:     boolean;
  ambientLab:    boolean;
}

// ---------------------------------------------------------------------------
// App state (Zustand store shapes)
// ---------------------------------------------------------------------------

export interface DivergenceState {
  current:    number;
  previous:   number | null;
  history:    DivergenceHistory[];
  isShifting: boolean;
}

export interface PresenceState {
  onlineMembers: LabMemberSummary[];
  totalOnline:   number;
}

export interface UIState {
  theme:      Theme;
  crtEffects: CRTEffectConfig;
  sound:      SoundConfig;
  sidebarOpen: boolean;
}
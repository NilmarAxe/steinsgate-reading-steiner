-- CreateEnum
CREATE TYPE "Role" AS ENUM ('LAB_MEMBER', 'ADMIN', 'OBSERVER');

-- CreateEnum
CREATE TYPE "DMailStatus" AS ENUM ('PENDING', 'SENT', 'RECEIVED', 'FAILED', 'RECALLED');

-- CreateEnum
CREATE TYPE "WorldLineState" AS ENUM ('ACTIVE', 'DIVERGED', 'COLLAPSED', 'CONVERGENT', 'STEINS_GATE');

-- CreateEnum
CREATE TYPE "AchievementCategory" AS ENUM ('DMAIL', 'WORLDLINE', 'SOCIAL', 'EXPLORATION', 'TEMPORAL', 'LEGEND');

-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'SYSTEM', 'DMAIL', 'DIVERGENCE', 'ALERT');

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" TIMESTAMP(3),
    "password_hash" TEXT,
    "name" TEXT,
    "image" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_members" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "member_number" INTEGER NOT NULL,
    "nickname" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Lab Member',
    "bio" TEXT,
    "catchphrase" TEXT,
    "avatar_url" TEXT,
    "role" "Role" NOT NULL DEFAULT 'LAB_MEMBER',
    "divergence_experience" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dmails_sent" INTEGER NOT NULL DEFAULT 0,
    "dmails_received" INTEGER NOT NULL DEFAULT 0,
    "world_lines_visited" INTEGER NOT NULL DEFAULT 0,
    "reading_steiner_count" INTEGER NOT NULL DEFAULT 0,
    "is_online" BOOLEAN NOT NULL DEFAULT false,
    "last_seen_at" TIMESTAMP(3),
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "current_world_line_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dmails" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "status" "DMailStatus" NOT NULL DEFAULT 'PENDING',
    "sent_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "target_timestamp" TIMESTAMP(3),
    "divergence_shift" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "is_encrypted" BOOLEAN NOT NULL DEFAULT false,
    "encryption_key" TEXT,
    "self_destructs" BOOLEAN NOT NULL DEFAULT false,
    "destruct_at" TIMESTAMP(3),
    "sender_id" TEXT NOT NULL,
    "recipient_id" TEXT,
    "world_line_id" TEXT NOT NULL,
    "recalled_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dmails_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "world_lines" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "divergence_value" DOUBLE PRECISION NOT NULL,
    "state" "WorldLineState" NOT NULL DEFAULT 'ACTIVE',
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#00ff00',
    "parent_world_line_id" TEXT,
    "trigger_dmail_id" TEXT,
    "dmail_count" INTEGER NOT NULL DEFAULT 0,
    "member_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "collapsed_at" TIMESTAMP(3),

    CONSTRAINT "world_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timeline_events" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "event_date" TIMESTAMP(3) NOT NULL,
    "is_canon" BOOLEAN NOT NULL DEFAULT false,
    "world_line_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timeline_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_rooms" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_private" BOOLEAN NOT NULL DEFAULT false,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "type" "MessageType" NOT NULL DEFAULT 'TEXT',
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "divergence_at_send" DOUBLE PRECISION,
    "author_id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "reply_to_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMP(3),

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "achievements" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "AchievementCategory" NOT NULL,
    "icon" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 10,
    "is_secret" BOOLEAN NOT NULL DEFAULT false,
    "is_legacy" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "achievements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_achievements" (
    "id" TEXT NOT NULL,
    "unlocked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "member_id" TEXT NOT NULL,
    "achievement_id" TEXT NOT NULL,

    CONSTRAINT "member_achievements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" "MessageType" NOT NULL DEFAULT 'SYSTEM',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "action_url" TEXT,
    "member_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "terminal_logs" (
    "id" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "output" TEXT,
    "is_success" BOOLEAN NOT NULL DEFAULT true,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "terminal_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_provider_account_id_key" ON "accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_session_token_key" ON "sessions"("session_token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "lab_members_user_id_key" ON "lab_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "lab_members_member_number_key" ON "lab_members"("member_number");

-- CreateIndex
CREATE UNIQUE INDEX "lab_members_nickname_key" ON "lab_members"("nickname");

-- CreateIndex
CREATE INDEX "dmails_sender_id_idx" ON "dmails"("sender_id");

-- CreateIndex
CREATE INDEX "dmails_recipient_id_idx" ON "dmails"("recipient_id");

-- CreateIndex
CREATE INDEX "dmails_world_line_id_idx" ON "dmails"("world_line_id");

-- CreateIndex
CREATE INDEX "dmails_status_idx" ON "dmails"("status");

-- CreateIndex
CREATE UNIQUE INDEX "world_lines_divergence_value_key" ON "world_lines"("divergence_value");

-- CreateIndex
CREATE UNIQUE INDEX "world_lines_trigger_dmail_id_key" ON "world_lines"("trigger_dmail_id");

-- CreateIndex
CREATE INDEX "world_lines_state_idx" ON "world_lines"("state");

-- CreateIndex
CREATE INDEX "world_lines_divergence_value_idx" ON "world_lines"("divergence_value");

-- CreateIndex
CREATE INDEX "timeline_events_world_line_id_idx" ON "timeline_events"("world_line_id");

-- CreateIndex
CREATE UNIQUE INDEX "chat_rooms_name_key" ON "chat_rooms"("name");

-- CreateIndex
CREATE INDEX "chat_messages_room_id_idx" ON "chat_messages"("room_id");

-- CreateIndex
CREATE INDEX "chat_messages_author_id_idx" ON "chat_messages"("author_id");

-- CreateIndex
CREATE INDEX "chat_messages_created_at_idx" ON "chat_messages"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "achievements_key_key" ON "achievements"("key");

-- CreateIndex
CREATE UNIQUE INDEX "member_achievements_member_id_achievement_id_key" ON "member_achievements"("member_id", "achievement_id");

-- CreateIndex
CREATE INDEX "notifications_member_id_is_read_idx" ON "notifications"("member_id", "is_read");

-- CreateIndex
CREATE INDEX "terminal_logs_member_id_idx" ON "terminal_logs"("member_id");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_members" ADD CONSTRAINT "lab_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_members" ADD CONSTRAINT "lab_members_current_world_line_id_fkey" FOREIGN KEY ("current_world_line_id") REFERENCES "world_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dmails" ADD CONSTRAINT "dmails_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "lab_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dmails" ADD CONSTRAINT "dmails_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "lab_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dmails" ADD CONSTRAINT "dmails_world_line_id_fkey" FOREIGN KEY ("world_line_id") REFERENCES "world_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dmails" ADD CONSTRAINT "dmails_recalled_by_id_fkey" FOREIGN KEY ("recalled_by_id") REFERENCES "dmails"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_lines" ADD CONSTRAINT "world_lines_parent_world_line_id_fkey" FOREIGN KEY ("parent_world_line_id") REFERENCES "world_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_lines" ADD CONSTRAINT "world_lines_trigger_dmail_id_fkey" FOREIGN KEY ("trigger_dmail_id") REFERENCES "dmails"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_world_line_id_fkey" FOREIGN KEY ("world_line_id") REFERENCES "world_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "lab_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_reply_to_id_fkey" FOREIGN KEY ("reply_to_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_achievements" ADD CONSTRAINT "member_achievements_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "lab_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_achievements" ADD CONSTRAINT "member_achievements_achievement_id_fkey" FOREIGN KEY ("achievement_id") REFERENCES "achievements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "lab_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Model parity migration for databases created before all current Sequelize
-- models and columns existed. Every statement is forward-only and re-runnable.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_users_role') THEN
    CREATE TYPE "enum_users_role" AS ENUM ('admin', 'user');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_items_type') THEN
    CREATE TYPE "enum_items_type" AS ENUM ('cg', 'sc', 'co', 'la');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_items_category') THEN
    CREATE TYPE "enum_items_category" AS ENUM ('cg', 'sc', 'co', 'la');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_email_suppressions_reason') THEN
    CREATE TYPE "enum_email_suppressions_reason" AS ENUM (
      'hard_bounce',
      'soft_bounce',
      'complaint',
      'unsubscribe'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_game_sessions_status') THEN
    CREATE TYPE "enum_game_sessions_status" AS ENUM ('waiting', 'active', 'ended');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "google_subject" VARCHAR(255),
  "country" VARCHAR(255),
  "province" VARCHAR(255),
  "avatar" VARCHAR(255),
  "longitude" DOUBLE PRECISION,
  "latitude" DOUBLE PRECISION,
  "region" VARCHAR(255),
  "section" VARCHAR(255),
  "section_id" VARCHAR(64),
  "role" "enum_users_role" NOT NULL DEFAULT 'user',
  "current_streak" INTEGER NOT NULL DEFAULT 0,
  "longest_streak" INTEGER NOT NULL DEFAULT 0,
  "last_activity_date" DATE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "google_subject" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "province" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "region" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "section" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "section_id" VARCHAR(64);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "role" "enum_users_role";
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'user';
UPDATE "users" SET "role" = 'user' WHERE "role" IS NULL;
ALTER TABLE "users" ALTER COLUMN "role" SET NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "current_streak" INTEGER;
ALTER TABLE "users" ALTER COLUMN "current_streak" SET DEFAULT 0;
UPDATE "users" SET "current_streak" = 0 WHERE "current_streak" IS NULL;
ALTER TABLE "users" ALTER COLUMN "current_streak" SET NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "longest_streak" INTEGER;
ALTER TABLE "users" ALTER COLUMN "longest_streak" SET DEFAULT 0;
UPDATE "users" SET "longest_streak" = 0 WHERE "longest_streak" IS NULL;
ALTER TABLE "users" ALTER COLUMN "longest_streak" SET NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_activity_date" DATE;
CREATE UNIQUE INDEX IF NOT EXISTS "users_google_subject_unique"
  ON "users" ("google_subject")
  WHERE "google_subject" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "refresh_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "tokenHash" VARCHAR(64) NOT NULL UNIQUE,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "revokedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "revokedAt" TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS "sync_records" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "entityType" VARCHAR(32) NOT NULL,
  "entityId" VARCHAR(128) NOT NULL,
  "data" JSONB NOT NULL,
  "revision" BIGINT NOT NULL,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "sync_records_user_entity_unique"
    UNIQUE ("userId", "entityType", "entityId")
);
ALTER TABLE "sync_records" ADD COLUMN IF NOT EXISTS "isDeleted" BOOLEAN;
ALTER TABLE "sync_records" ALTER COLUMN "isDeleted" SET DEFAULT false;
UPDATE "sync_records" SET "isDeleted" = false WHERE "isDeleted" IS NULL;
ALTER TABLE "sync_records" ALTER COLUMN "isDeleted" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "sync_events" (
  "id" BIGSERIAL PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "entityType" VARCHAR(32) NOT NULL,
  "entityId" VARCHAR(128) NOT NULL,
  "operation" VARCHAR(8) NOT NULL,
  "data" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "sync_mutations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "clientMutationId" VARCHAR(128) NOT NULL,
  "requestHash" VARCHAR(64) NOT NULL,
  "result" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "sync_mutations_user_client_id_unique"
    UNIQUE ("userId", "clientMutationId")
);

CREATE TABLE IF NOT EXISTS "otps" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "code" VARCHAR(255) NOT NULL,
  "opt_number" VARCHAR(255),
  "is_used" BOOLEAN NOT NULL DEFAULT false,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "isVerified" BOOLEAN NOT NULL DEFAULT false,
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "requestIp" VARCHAR(255),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "otps" ADD COLUMN IF NOT EXISTS "opt_number" VARCHAR(255);
ALTER TABLE "otps" ADD COLUMN IF NOT EXISTS "is_used" BOOLEAN;
ALTER TABLE "otps" ALTER COLUMN "is_used" SET DEFAULT false;
UPDATE "otps" SET "is_used" = false WHERE "is_used" IS NULL;
ALTER TABLE "otps" ALTER COLUMN "is_used" SET NOT NULL;
ALTER TABLE "otps" ADD COLUMN IF NOT EXISTS "isVerified" BOOLEAN;
ALTER TABLE "otps" ALTER COLUMN "isVerified" SET DEFAULT false;
UPDATE "otps" SET "isVerified" = false WHERE "isVerified" IS NULL;
ALTER TABLE "otps" ALTER COLUMN "isVerified" SET NOT NULL;
ALTER TABLE "otps" ADD COLUMN IF NOT EXISTS "attemptCount" INTEGER;
ALTER TABLE "otps" ALTER COLUMN "attemptCount" SET DEFAULT 0;
UPDATE "otps" SET "attemptCount" = 0 WHERE "attemptCount" IS NULL;
ALTER TABLE "otps" ALTER COLUMN "attemptCount" SET NOT NULL;
ALTER TABLE "otps" ADD COLUMN IF NOT EXISTS "requestIp" VARCHAR(255);

CREATE TABLE IF NOT EXISTS "sections" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "items" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "type" "enum_items_type",
  "category" "enum_items_category",
  "section_id" VARCHAR(64) NOT NULL,
  "year" INTEGER NOT NULL,
  "universal" BOOLEAN NOT NULL DEFAULT false,
  "is_all_sections" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "category" "enum_items_category";
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "type" "enum_items_type";
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "universal" BOOLEAN;
ALTER TABLE "items" ALTER COLUMN "universal" SET DEFAULT false;
UPDATE "items" SET "universal" = false WHERE "universal" IS NULL;
ALTER TABLE "items" ALTER COLUMN "universal" SET NOT NULL;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "is_all_sections" BOOLEAN;
ALTER TABLE "items" ALTER COLUMN "is_all_sections" SET DEFAULT false;
UPDATE "items" SET "is_all_sections" = false
WHERE "is_all_sections" IS NULL;
ALTER TABLE "items" ALTER COLUMN "is_all_sections" SET NOT NULL;
UPDATE "items"
SET "category" = ("type"::text::"enum_items_category")
WHERE "category" IS NULL AND "type" IS NOT NULL;
UPDATE "items"
SET "type" = ("category"::text::"enum_items_type")
WHERE "type" IS NULL AND "category" IS NOT NULL;
UPDATE "items"
SET "is_all_sections" = COALESCE("is_all_sections", false) OR COALESCE("universal", false),
    "universal" = COALESCE("is_all_sections", false) OR COALESCE("universal", false);

CREATE TABLE IF NOT EXISTS "item_courses" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "course" VARCHAR(128) NOT NULL,
  "item_id" UUID NOT NULL REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "passage" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "item_courses" ADD COLUMN IF NOT EXISTS "passage" TEXT;

CREATE TABLE IF NOT EXISTS "item_questions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "question" TEXT NOT NULL,
  "item_course_id" UUID NOT NULL REFERENCES "item_courses" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "options" TEXT[] NOT NULL,
  "answer" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "courses" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" VARCHAR(255) NOT NULL,
  "section_id" VARCHAR(64) REFERENCES "sections" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "item_id" UUID REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(255),
  "passage" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "item_id" UUID REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "title" VARCHAR(255);
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "passage" TEXT;

CREATE TABLE IF NOT EXISTS "levels" (
  "id" SERIAL PRIMARY KEY,
  "course_id" UUID NOT NULL REFERENCES "courses" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(255),
  "passage" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "levels" ADD COLUMN IF NOT EXISTS "title" VARCHAR(255);
ALTER TABLE "levels" ADD COLUMN IF NOT EXISTS "passage" TEXT;

CREATE TABLE IF NOT EXISTS "modele" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "title" VARCHAR(255) NOT NULL,
  "pin" BOOLEAN NOT NULL DEFAULT false,
  "auto_scroll" BOOLEAN NOT NULL DEFAULT false,
  "public" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "modele" ADD COLUMN IF NOT EXISTS "pin" BOOLEAN;
ALTER TABLE "modele" ALTER COLUMN "pin" SET DEFAULT false;
UPDATE "modele" SET "pin" = false WHERE "pin" IS NULL;
ALTER TABLE "modele" ALTER COLUMN "pin" SET NOT NULL;
ALTER TABLE "modele" ADD COLUMN IF NOT EXISTS "auto_scroll" BOOLEAN;
ALTER TABLE "modele" ALTER COLUMN "auto_scroll" SET DEFAULT false;
UPDATE "modele" SET "auto_scroll" = false WHERE "auto_scroll" IS NULL;
ALTER TABLE "modele" ALTER COLUMN "auto_scroll" SET NOT NULL;
ALTER TABLE "modele" ADD COLUMN IF NOT EXISTS "public" BOOLEAN;
ALTER TABLE "modele" ALTER COLUMN "public" SET DEFAULT false;
UPDATE "modele" SET "public" = false WHERE "public" IS NULL;
ALTER TABLE "modele" ALTER COLUMN "public" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "question" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "text" TEXT,
  "response" TEXT[],
  "correct_answer" INTEGER,
  "time" INTEGER,
  "level_id" INTEGER REFERENCES "levels" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "modele_id" UUID REFERENCES "modele" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "question" TEXT,
  "time_limit" INTEGER,
  "course_id" UUID REFERENCES "courses" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "question" ADD COLUMN IF NOT EXISTS "question" TEXT;
ALTER TABLE "question" ADD COLUMN IF NOT EXISTS "time_limit" INTEGER;
ALTER TABLE "question" ADD COLUMN IF NOT EXISTS "course_id" UUID REFERENCES "courses" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "email_suppressions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "reason" "enum_email_suppressions_reason" NOT NULL,
  "softBounceCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "email_suppressions" ADD COLUMN IF NOT EXISTS "softBounceCount" INTEGER;
ALTER TABLE "email_suppressions" ALTER COLUMN "softBounceCount" SET DEFAULT 0;
UPDATE "email_suppressions" SET "softBounceCount" = 0 WHERE "softBounceCount" IS NULL;
ALTER TABLE "email_suppressions" ALTER COLUMN "softBounceCount" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "webhook_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "eventId" VARCHAR(255) NOT NULL UNIQUE,
  "eventType" VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "responses" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "question_id" UUID NOT NULL REFERENCES "question" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "question" TEXT,
  "option_text" TEXT NOT NULL,
  "is_correct" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "responses" ADD COLUMN IF NOT EXISTS "question" TEXT;
ALTER TABLE "responses" ADD COLUMN IF NOT EXISTS "is_correct" BOOLEAN;
ALTER TABLE "responses" ALTER COLUMN "is_correct" SET DEFAULT false;
UPDATE "responses" SET "is_correct" = false WHERE "is_correct" IS NULL;
ALTER TABLE "responses" ALTER COLUMN "is_correct" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "revisions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(255) NOT NULL,
  "auto_scroll" BOOLEAN NOT NULL DEFAULT false,
  "public" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "revisions" ADD COLUMN IF NOT EXISTS "auto_scroll" BOOLEAN;
ALTER TABLE "revisions" ALTER COLUMN "auto_scroll" SET DEFAULT false;
UPDATE "revisions" SET "auto_scroll" = false WHERE "auto_scroll" IS NULL;
ALTER TABLE "revisions" ALTER COLUMN "auto_scroll" SET NOT NULL;
ALTER TABLE "revisions" ADD COLUMN IF NOT EXISTS "public" BOOLEAN;
ALTER TABLE "revisions" ALTER COLUMN "public" SET DEFAULT false;
UPDATE "revisions" SET "public" = false WHERE "public" IS NULL;
ALTER TABLE "revisions" ALTER COLUMN "public" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "revision_questions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "revision_id" UUID NOT NULL REFERENCES "revisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "question_id" UUID NOT NULL REFERENCES "question" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "question_order" INTEGER NOT NULL,
  "time_limit" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "revision_questions" ADD COLUMN IF NOT EXISTS "time_limit" INTEGER;

CREATE TABLE IF NOT EXISTS "game_sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "revision_id" UUID NOT NULL REFERENCES "revisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "host_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "pin_code" VARCHAR(6) NOT NULL UNIQUE,
  "status" "enum_game_sessions_status" NOT NULL DEFAULT 'waiting',
  "current_question_index" INTEGER NOT NULL DEFAULT 0,
  "started_at" TIMESTAMPTZ,
  "question_started_at" TIMESTAMPTZ,
  "ended_at" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "started_at" TIMESTAMPTZ;
ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "question_started_at" TIMESTAMPTZ;
ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "ended_at" TIMESTAMPTZ;
ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "current_question_index" INTEGER;
ALTER TABLE "game_sessions" ALTER COLUMN "current_question_index" SET DEFAULT 0;
UPDATE "game_sessions" SET "current_question_index" = 0 WHERE "current_question_index" IS NULL;
ALTER TABLE "game_sessions" ALTER COLUMN "current_question_index" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "game_players" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "game_session_id" UUID NOT NULL REFERENCES "game_sessions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "nickname" VARCHAR(100) NOT NULL,
  "score" INTEGER NOT NULL DEFAULT 0,
  "joined_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "game_players" ADD COLUMN IF NOT EXISTS "user_id" UUID REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "game_players" ADD COLUMN IF NOT EXISTS "score" INTEGER;
ALTER TABLE "game_players" ALTER COLUMN "score" SET DEFAULT 0;
UPDATE "game_players" SET "score" = 0 WHERE "score" IS NULL;
ALTER TABLE "game_players" ALTER COLUMN "score" SET NOT NULL;
ALTER TABLE "game_players" ADD COLUMN IF NOT EXISTS "joined_at" TIMESTAMPTZ;
ALTER TABLE "game_players" ALTER COLUMN "joined_at" SET DEFAULT NOW();
UPDATE "game_players" SET "joined_at" = NOW() WHERE "joined_at" IS NULL;
ALTER TABLE "game_players" ALTER COLUMN "joined_at" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "player_answers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "game_player_id" UUID NOT NULL REFERENCES "game_players" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "question_id" UUID NOT NULL REFERENCES "question" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "response_id" UUID NOT NULL REFERENCES "responses" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "is_correct" BOOLEAN NOT NULL,
  "time_taken_ms" INTEGER NOT NULL,
  "answered_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "player_answers" ADD COLUMN IF NOT EXISTS "is_correct" BOOLEAN;
UPDATE "player_answers" SET "is_correct" = false WHERE "is_correct" IS NULL;
ALTER TABLE "player_answers" ALTER COLUMN "is_correct" SET NOT NULL;
ALTER TABLE "player_answers" ADD COLUMN IF NOT EXISTS "time_taken_ms" INTEGER;
UPDATE "player_answers" SET "time_taken_ms" = 0 WHERE "time_taken_ms" IS NULL;
ALTER TABLE "player_answers" ALTER COLUMN "time_taken_ms" SET NOT NULL;
ALTER TABLE "player_answers" ADD COLUMN IF NOT EXISTS "answered_at" TIMESTAMPTZ;
ALTER TABLE "player_answers" ALTER COLUMN "answered_at" SET DEFAULT NOW();
UPDATE "player_answers" SET "answered_at" = NOW() WHERE "answered_at" IS NULL;
ALTER TABLE "player_answers" ALTER COLUMN "answered_at" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_google_subject_unique"
  ON "users" ("google_subject")
  WHERE "google_subject" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id" ON "refresh_tokens" ("userId");
CREATE INDEX IF NOT EXISTS "refresh_tokens_active_expiry"
  ON "refresh_tokens" ("expiresAt")
  WHERE "revokedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "sync_records_user_id" ON "sync_records" ("userId");
CREATE INDEX IF NOT EXISTS "sync_events_user_id_cursor" ON "sync_events" ("userId", "id");
CREATE INDEX IF NOT EXISTS "otps_user_id" ON "otps" ("userId");
CREATE INDEX IF NOT EXISTS "otps_request_ip_created_at" ON "otps" ("requestIp", "createdAt");
CREATE INDEX IF NOT EXISTS "item_courses_item_id" ON "item_courses" ("item_id");
CREATE INDEX IF NOT EXISTS "item_questions_item_course_id" ON "item_questions" ("item_course_id");
CREATE INDEX IF NOT EXISTS "courses_section_id" ON "courses" ("section_id");
CREATE INDEX IF NOT EXISTS "courses_item_id" ON "courses" ("item_id");
CREATE INDEX IF NOT EXISTS "levels_course_id" ON "levels" ("course_id");
CREATE INDEX IF NOT EXISTS "question_level_id" ON "question" ("level_id");
CREATE INDEX IF NOT EXISTS "question_modele_id" ON "question" ("modele_id");
CREATE INDEX IF NOT EXISTS "question_course_id" ON "question" ("course_id");
CREATE INDEX IF NOT EXISTS "responses_question_id" ON "responses" ("question_id");
CREATE INDEX IF NOT EXISTS "revisions_user_id" ON "revisions" ("user_id");
CREATE INDEX IF NOT EXISTS "revision_questions_revision_id" ON "revision_questions" ("revision_id");
CREATE INDEX IF NOT EXISTS "revision_questions_question_id" ON "revision_questions" ("question_id");
CREATE INDEX IF NOT EXISTS "game_sessions_revision_id" ON "game_sessions" ("revision_id");
CREATE INDEX IF NOT EXISTS "game_sessions_host_id" ON "game_sessions" ("host_id");
CREATE INDEX IF NOT EXISTS "game_players_game_session_id" ON "game_players" ("game_session_id");
CREATE INDEX IF NOT EXISTS "game_players_user_id" ON "game_players" ("user_id");
CREATE INDEX IF NOT EXISTS "player_answers_game_player_id" ON "player_answers" ("game_player_id");
CREATE INDEX IF NOT EXISTS "player_answers_question_id" ON "player_answers" ("question_id");
CREATE INDEX IF NOT EXISTS "player_answers_response_id" ON "player_answers" ("response_id");
CREATE UNIQUE INDEX IF NOT EXISTS "player_answers_game_player_question_unique"
  ON "player_answers" ("game_player_id", "question_id");

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "google_subject" VARCHAR(255);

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

CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id" ON "refresh_tokens" ("userId");
CREATE INDEX IF NOT EXISTS "refresh_tokens_active_expiry"
  ON "refresh_tokens" ("expiresAt")
  WHERE "revokedAt" IS NULL;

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

CREATE INDEX IF NOT EXISTS "sync_records_user_id" ON "sync_records" ("userId");

CREATE TABLE IF NOT EXISTS "sync_events" (
  "id" BIGSERIAL PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "entityType" VARCHAR(32) NOT NULL,
  "entityId" VARCHAR(128) NOT NULL,
  "operation" VARCHAR(8) NOT NULL,
  "data" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "sync_events_user_id_cursor" ON "sync_events" ("userId", "id");

CREATE TABLE IF NOT EXISTS "sync_mutations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "clientMutationId" VARCHAR(128) NOT NULL,
  "requestHash" VARCHAR(64) NOT NULL,
  "result" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "sync_mutations_user_client_id_unique" UNIQUE ("userId", "clientMutationId")
);

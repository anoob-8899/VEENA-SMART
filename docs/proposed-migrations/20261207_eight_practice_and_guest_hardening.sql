-- =============================================================================
-- Veena Driving School — Proposed Additive Migration (REQUIRES APPROVAL)
-- Target: PostgreSQL (Supabase public schema)
-- Status: NOT APPLIED — Review migration SQL and cross-portal impact before
--         updating prisma/schema.prisma or deploying via `prisma migrate deploy`.
-- =============================================================================

-- 1. Phase H: Add Two-Wheeler Figure-8 Practice Track to SessionType enum.
--    Safe & additive: preserves all existing enum values (H_PRACTICE,
--    ROAD_PRACTICE, BASICS, MOCK_TEST) and all existing Booking/PracticeType rows.
ALTER TYPE "SessionType" ADD VALUE IF NOT EXISTS 'EIGHT_PRACTICE';

-- 2. Phases D, E, F: Additive nullable columns on Booking for explicit
--    reservation hold tracking, quoted fee lock-in, and idempotent retries.
ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "reservationExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "quotedFeeAmount" INTEGER,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Booking_idempotencyKey_key"
  ON "Booking"("idempotencyKey");

-- 3. Phase F: Additive nullable idempotency key on PaymentRecord.
ALTER TABLE "PaymentRecord"
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "PaymentRecord_idempotencyKey_key"
  ON "PaymentRecord"("idempotencyKey");

-- 4. Phases E, F, L: Performance indexes matching Guest reservation expiration
--    cleanup and case-insensitive / exact transactionRef duplicate checks.
CREATE INDEX IF NOT EXISTS "Booking_isGuest_status_createdAt_idx"
  ON "Booking"("isGuest", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "PaymentRecord_transactionRef_idx"
  ON "PaymentRecord"("transactionRef");

-- 5. Phase K (Optional): Distributed PostgreSQL rate-limiting bucket table
--    if Upstash Redis is not provisioned for multi-instance serverless limits.
CREATE TABLE IF NOT EXISTS "RateLimitBucket" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 1,
  "resetAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

CREATE INDEX IF NOT EXISTS "RateLimitBucket_resetAt_idx"
  ON "RateLimitBucket"("resetAt");

-- =============================================================================
-- IMPORTANT ADMINISTRATOR CONFIGURATION NOTE (DO NOT AUTO-INVENT):
-- After this migration is approved and applied, an authorised administrator must
-- insert/configure the official 8 Practice Track PracticeType and SchoolSetting
-- values (pricing, duration, capacity) via Admin Settings / Practice Types:
--   - PracticeType: code = 'EIGHT-PRACTICE', sessionType = 'EIGHT_PRACTICE'
--   - SchoolSetting: 'eight_practice_capacity', 'eight_practice_fee'
-- =============================================================================

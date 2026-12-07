-- AlterTable: StudentProfile additive fields for additional classes and course attendance completion
ALTER TABLE "StudentProfile"
  ADD COLUMN IF NOT EXISTS "additionalClasses" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "attendanceCompletedAt" TIMESTAMP(3);

-- AlterTable: AttendanceRecord additive fields for digital attendance card
ALTER TABLE "AttendanceRecord"
  ADD COLUMN IF NOT EXISTS "classNumber" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleCategory" "VehicleCategory",
  ADD COLUMN IF NOT EXISTS "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable: AttendanceCorrectionLog for full audit history of attendance corrections
CREATE TABLE IF NOT EXISTS "AttendanceCorrectionLog" (
  "id" TEXT NOT NULL,
  "attendanceRecordId" TEXT NOT NULL,
  "correctedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "previousStatus" "AttendanceStatus" NOT NULL,
  "newStatus" "AttendanceStatus" NOT NULL,
  "previousDate" TIMESTAMP(3) NOT NULL,
  "newDate" TIMESTAMP(3) NOT NULL,
  "previousClassNumber" INTEGER,
  "newClassNumber" INTEGER,
  "previousVehicleCategory" "VehicleCategory",
  "newVehicleCategory" "VehicleCategory",
  "previousInstructorId" TEXT NOT NULL,
  "newInstructorId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AttendanceCorrectionLog_pkey" PRIMARY KEY ("id")
);

-- Enable Row Level Security on new table (accessed exclusively via Prisma server-side)
ALTER TABLE "AttendanceCorrectionLog" ENABLE ROW LEVEL SECURITY;

-- AddForeignKeys (idempotent via DO block)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceCorrectionLog_attendanceRecordId_fkey'
  ) THEN
    ALTER TABLE "AttendanceCorrectionLog"
      ADD CONSTRAINT "AttendanceCorrectionLog_attendanceRecordId_fkey"
      FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceCorrectionLog_correctedById_fkey'
  ) THEN
    ALTER TABLE "AttendanceCorrectionLog"
      ADD CONSTRAINT "AttendanceCorrectionLog_correctedById_fkey"
      FOREIGN KEY ("correctedById") REFERENCES "User"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Non-destructive backfill for existing AttendanceRecord rows
UPDATE "AttendanceRecord"
SET "markedAt" = "createdAt"
WHERE "markedAt" <> "createdAt";

WITH ranked_credit AS (
  SELECT
    ar.id,
    ROW_NUMBER() OVER (
      PARTITION BY ar."studentId"
      ORDER BY ar.date ASC, ar."createdAt" ASC, ar.id ASC
    ) AS seq_num
  FROM "AttendanceRecord" ar
  WHERE ar.status IN ('PRESENT', 'LATE')
    AND ar."classNumber" IS NULL
)
UPDATE "AttendanceRecord" ar
SET "classNumber" = rc.seq_num
FROM ranked_credit rc
WHERE ar.id = rc.id;

UPDATE "AttendanceRecord" ar
SET "vehicleCategory" = CASE
  WHEN c."vehicleCategory" = 'LMV_MCWG' THEN 'LMV'::"VehicleCategory"
  ELSE c."vehicleCategory"
END
FROM "StudentProfile" sp
JOIN "Course" c ON c.id = sp."courseId"
WHERE ar."studentId" = sp.id
  AND ar."vehicleCategory" IS NULL;

-- Indexes for sequential card lookups, concurrency safety, and correction audit logs
CREATE INDEX IF NOT EXISTS "AttendanceRecord_studentId_status_classNumber_idx"
  ON "AttendanceRecord" ("studentId", "status", "classNumber");

CREATE INDEX IF NOT EXISTS "AttendanceRecord_studentId_date_idx"
  ON "AttendanceRecord" ("studentId", "date");

CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceRecord_studentId_classNumber_active_key"
  ON "AttendanceRecord" ("studentId", "classNumber")
  WHERE "classNumber" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionLog_attendanceRecordId_createdAt_idx"
  ON "AttendanceCorrectionLog" ("attendanceRecordId", "createdAt");

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionLog_correctedById_createdAt_idx"
  ON "AttendanceCorrectionLog" ("correctedById", "createdAt");

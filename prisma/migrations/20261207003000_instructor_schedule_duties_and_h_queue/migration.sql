-- CreateEnum
CREATE TYPE "InstructorActivityType" AS ENUM (
  'FOUR_WHEELER_ROAD_PRACTICE',
  'TWO_WHEELER_ROAD_PRACTICE',
  'H_GROUND_PRACTICE',
  'H_TEST_ASSISTANCE',
  'TWO_WHEELER_GROUND_PRACTICE',
  'DRIVING_TEST_ASSISTANCE',
  'STUDENT_TRAINING_SESSION',
  'OTHER_DUTY'
);

-- CreateEnum
CREATE TYPE "DutyTaskStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "HGroundQueueStatus" AS ENUM ('EXPECTED', 'ARRIVED', 'WAITING', 'PRACTISING', 'COMPLETED', 'ABSENT');

-- AlterTable
ALTER TABLE "Booking"
  ADD COLUMN "location" TEXT,
  ADD COLUMN "completedAt" TIMESTAMP(3),
  ADD COLUMN "hQueueStatus" "HGroundQueueStatus",
  ADD COLUMN "actualArrivalAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PracticeSession"
  ALTER COLUMN "practiceTypeId" DROP NOT NULL,
  ADD COLUMN "isOperationalDuty" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "activityType" "InstructorActivityType",
  ADD COLUMN "title" TEXT,
  ADD COLUMN "location" TEXT,
  ADD COLUMN "taskStatus" "DutyTaskStatus" NOT NULL DEFAULT 'SCHEDULED',
  ADD COLUMN "completedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PracticeSessionStudent" (
  "id" TEXT NOT NULL,
  "practiceSessionId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "queueNumber" INTEGER,
  "hQueueStatus" "HGroundQueueStatus" NOT NULL DEFAULT 'EXPECTED',
  "actualArrivalAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PracticeSessionStudent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PracticeSession_instructorId_scheduledDate_isOperationalDut_idx"
  ON "PracticeSession"("instructorId", "scheduledDate", "isOperationalDuty");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeSessionStudent_practiceSessionId_studentId_key"
  ON "PracticeSessionStudent"("practiceSessionId", "studentId");

-- CreateIndex
CREATE INDEX "PracticeSessionStudent_studentId_idx"
  ON "PracticeSessionStudent"("studentId");

-- CreateIndex
CREATE INDEX "PracticeSessionStudent_practiceSessionId_queueNumber_idx"
  ON "PracticeSessionStudent"("practiceSessionId", "queueNumber");

-- AddForeignKey
ALTER TABLE "PracticeSessionStudent"
  ADD CONSTRAINT "PracticeSessionStudent_practiceSessionId_fkey"
  FOREIGN KEY ("practiceSessionId") REFERENCES "PracticeSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeSessionStudent"
  ADD CONSTRAINT "PracticeSessionStudent_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "StudentProfile"
  ADD COLUMN "twoWheelerTestDate" TIMESTAMP(3),
  ADD COLUMN "fourWheelerTestDate" TIMESTAMP(3),
  ADD COLUMN "drivingTestLocation" TEXT;

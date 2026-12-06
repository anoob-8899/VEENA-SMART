-- CreateEnum
CREATE TYPE "DailySessionStatus" AS ENUM ('SCHEDULED', 'CALLED', 'WAITING', 'PRACTISING', 'COMPLETED', 'POSTPONED');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "dailyStatus" "DailySessionStatus" NOT NULL DEFAULT 'SCHEDULED',
ADD COLUMN     "dailyStatusNote" TEXT,
ADD COLUMN     "dailyStatusUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "rescheduledFromDate" TIMESTAMP(3),
ADD COLUMN     "rescheduledFromTime" TEXT;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "drivingLicenceExpiry" TIMESTAMP(3),
ADD COLUMN     "drivingLicenceNumber" TEXT,
ADD COLUMN     "learnerLicenceExpiry" TIMESTAMP(3),
ADD COLUMN     "learnerLicenceNumber" TEXT;

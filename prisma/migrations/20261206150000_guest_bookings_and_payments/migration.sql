ALTER TABLE "Booking" ALTER COLUMN "studentId" DROP NOT NULL;
ALTER TABLE "Booking" ADD COLUMN "isGuest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "guestName" TEXT,
ADD COLUMN "guestPhone" TEXT,
ADD COLUMN "guestEmail" TEXT;

ALTER TABLE "BookingQueue" ALTER COLUMN "studentId" DROP NOT NULL;

ALTER TABLE "PaymentRecord" ALTER COLUMN "studentId" DROP NOT NULL;
ALTER TABLE "PaymentRecord" ALTER COLUMN "recordedById" DROP NOT NULL;
ALTER TABLE "PaymentRecord" ADD COLUMN "bookingId" TEXT,
ADD COLUMN "isGuest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "guestName" TEXT,
ADD COLUMN "guestPhone" TEXT,
ADD COLUMN "guestEmail" TEXT;

CREATE INDEX "Booking_isGuest_guestPhone_scheduledDate_idx" ON "Booking"("isGuest", "guestPhone", "scheduledDate");
CREATE INDEX "PaymentRecord_bookingId_idx" ON "PaymentRecord"("bookingId");

ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

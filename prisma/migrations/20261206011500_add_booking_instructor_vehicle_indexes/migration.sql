-- CreateIndex
CREATE INDEX "Booking_instructorId_scheduledDate_idx" ON "Booking"("instructorId", "scheduledDate");

-- CreateIndex
CREATE INDEX "Booking_vehicleId_scheduledDate_idx" ON "Booking"("vehicleId", "scheduledDate");

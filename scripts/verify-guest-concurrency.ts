/**
 * Veena Driving School — Controlled Database Concurrency & Expiration Test Suite.
 *
 * IMPORTANT SAFETY GUARD:
 * This script creates and cleans up isolated test rows prefixed with "TEST-CONC-"
 * in the target database. It refuses to run unless explicitly invoked with
 * `--allow-db-write` so it can NEVER accidentally mutate production records.
 *
 * Recommended usage: run against a staging/isolated PostgreSQL database:
 *   DATABASE_URL="<staging-url>" npx tsx scripts/verify-guest-concurrency.ts --allow-db-write --baseUrl=http://localhost:3000
 */

import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { addIstCalendarDays, getIstDateKey, parseIstDate } from "../src/lib/timezone";
import { expireAbandonedGuestReservations } from "../src/lib/guest-reservations";

async function main() {
  const args = process.argv.slice(2);
  if (!args.includes("--allow-db-write")) {
    console.error(
      "ABORTED: Concurrency tests create temporary rows in DATABASE_URL. " +
        "Pass --allow-db-write only after confirming an isolated/approved test database."
    );
    process.exit(2);
  }

  const baseUrlArg = args.find((a) => a.startsWith("--baseUrl="));
  const baseUrl = baseUrlArg ? baseUrlArg.split("=")[1] : "http://localhost:3000";
  const hostOrigin = new URL(baseUrl).origin;

  // Use a far-future date within the 180-day window so it never collides with real bookings
  const testDateKey = addIstCalendarDays(getIstDateKey(), 170);
  const testDateObj = parseIstDate(testDateKey)!;
  const createdBookingIds: string[] = [];

  try {
    const rCapSetting = await prisma.schoolSetting.findUnique({
      where: { key: "road_practice_capacity" },
    });
    const roadCapacity = Math.max(1, Number(rCapSetting?.value ?? "3") || 3);

    const inst = await prisma.instructorProfile.findFirst({
      where: { isActive: true, isAvailable: true },
      select: { id: true },
    });
    assert.ok(inst, "At least one active instructor is required.");

    // Seed (roadCapacity - 1) pre-existing test rows so exactly 1 slot remains at 07:00-07:45
    for (let i = 0; i < roadCapacity - 1; i++) {
      const b = await prisma.booking.create({
        data: {
          bookingCode: `TEST-CONC-SEED-${i}-${Date.now()}`,
          isGuest: true,
          guestName: `TEST-CONC Seed ${i}`,
          guestPhone: `90000000${10 + i}`,
          instructorId: inst.id,
          sessionType: "ROAD_PRACTICE",
          scheduledDate: testDateObj,
          startTime: "07:00",
          endTime: "07:45",
          status: "CONFIRMED",
        },
        select: { id: true },
      });
      createdBookingIds.push(b.id);
    }

    const postGuestBooking = async (idx: number, startTime: string, endTime: string, phone: string) => {
      const res = await fetch(`${baseUrl}/api/guest/bookings`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: hostOrigin,
          "sec-fetch-site": "same-origin",
          "x-forwarded-for": `198.51.100.${10 + idx}`,
        },
        body: JSON.stringify({
          guestName: `TEST-CONC Guest ${idx}`,
          guestPhone: phone,
          sessionType: "ROAD_PRACTICE",
          scheduledDate: testDateKey,
          startTime,
          endTime,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { booking?: { id: string; bookingCode: string } };
      if (json.booking?.id) createdBookingIds.push(json.booking.id);
      return { status: res.status, cookie: res.headers.get("set-cookie") ?? "", json };
    };

    // Scenario 1: Two guests competing for 1 remaining ROAD_PRACTICE slot
    const s1 = await Promise.all([
      postGuestBooking(1, "07:00", "07:45", "9111111101"),
      postGuestBooking(2, "07:00", "07:45", "9111111102"),
    ]);
    assert.equal(s1.filter((r) => r.status === 201).length, 1, "Exactly 1 of 2 must succeed");

    // Scenario 2: Five guests competing for 1 remaining slot at 08:00-08:45
    // Pre-fill (roadCapacity - 1) on 08:00
    for (let i = 0; i < roadCapacity - 1; i++) {
      const b = await prisma.booking.create({
        data: {
          bookingCode: `TEST-CONC-SEED8-${i}-${Date.now()}`,
          isGuest: true,
          guestName: `TEST-CONC Seed8 ${i}`,
          guestPhone: `90000001${10 + i}`,
          instructorId: inst.id,
          sessionType: "ROAD_PRACTICE",
          scheduledDate: testDateObj,
          startTime: "08:00",
          endTime: "08:45",
          status: "CONFIRMED",
        },
        select: { id: true },
      });
      createdBookingIds.push(b.id);
    }
    const s2 = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        postGuestBooking(10 + i, "08:00", "08:45", `922222220${i}`)
      )
    );
    assert.equal(s2.filter((r) => r.status === 201).length, 1, "Exactly 1 of 5 must succeed");

    // Scenario 3: Ten guests competing for open capacity at 09:00-09:45
    const s3 = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        postGuestBooking(30 + i, "09:00", "09:45", `933333330${i}`)
      )
    );
    const active0900 = await prisma.booking.count({
      where: {
        scheduledDate: testDateObj,
        startTime: "09:00",
        sessionType: "ROAD_PRACTICE",
        status: { in: ["CONFIRMED", "PENDING"] },
      },
    });
    assert.ok(active0900 <= roadCapacity, `Overbooking detected: ${active0900} > ${roadCapacity}`);
    assert.ok(s3.some((r) => r.status === 201));

    // Scenario 4: Duplicate booking requests from the same guest
    const s4 = await Promise.all([
      postGuestBooking(50, "10:00", "10:45", "9444444400"),
      postGuestBooking(51, "10:00", "10:45", "9444444400"),
    ]);
    assert.equal(s4.filter((r) => r.status === 201).length, 1, "Duplicate phone booking must be blocked");

    // Scenario 5: Abandoned hold expiration verification
    const staleHold = await prisma.booking.create({
      data: {
        bookingCode: `TEST-CONC-EXP-${Date.now()}`,
        isGuest: true,
        guestName: "TEST-CONC Expired Hold",
        guestPhone: "9555555500",
        instructorId: inst.id,
        sessionType: "H_PRACTICE",
        scheduledDate: testDateObj,
        startTime: "15:00",
        endTime: "15:45",
        status: "PENDING",
        createdAt: new Date(Date.now() - 120 * 60_000),
      },
      select: { id: true, bookingCode: true },
    });
    createdBookingIds.push(staleHold.id);

    await expireAbandonedGuestReservations(prisma, {
      bookingCodes: [staleHold.bookingCode],
      holdMinutes: 30,
    });
    const afterExpire = await prisma.booking.findUnique({
      where: { id: staleHold.id },
      select: { status: true, cancelledReason: true },
    });
    assert.equal(afterExpire?.status, "CANCELLED");

    console.log("ALL CONCURRENCY & EXPIRATION DATABASE VERIFICATIONS PASSED.");
  } finally {
    if (createdBookingIds.length > 0) {
      await prisma.paymentRecord.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.bookingQueue.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

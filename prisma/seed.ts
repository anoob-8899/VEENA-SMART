import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Veena Driving School development/demo database...");

  const adminHash = await bcrypt.hash("Admin@Veena2026", 12);
  const instructorHash = await bcrypt.hash("Instructor@Veena2026", 12);
  const studentHash = await bcrypt.hash("Student@Veena2026", 12);

  // School Settings
  const defaultSettings: Array<[string, string]> = [
    ["school_name", "Veena Driving School"],
    ["school_location", "Changanassery, Kerala, India"],
    ["h_practice_capacity", "1"],
    ["road_practice_capacity", "3"],
    ["default_registration_fee", "12500"],
    ["voucher_min_threshold", "15000"],
    ["voucher_discount_amount", "1000"],
    ["demo_tracking_enabled", "true"],
    ["about_summary", "Veena Driving School in Changanassery, Kerala provides structured, safety-first driver training for LMV, Two-Wheeler, and combined licence categories."],
  ];

  for (const [key, value] of defaultSettings) {
    await prisma.schoolSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  // Training Categories (Admin Configurable)
  const categories = [
    { name: "Basic vehicle familiarisation", description: "Controls, mirrors, seating posture, and dashboard checks", sortOrder: 1 },
    { name: "Steering control", description: "Smooth cornering, lane positioning, and turn recovery", sortOrder: 2 },
    { name: "Clutch and gear control", description: "Smooth take-off, gear shifting, and hill-hold coordination", sortOrder: 3 },
    { name: "Braking", description: "Progressive braking, emergency stops, and speed modulation", sortOrder: 4 },
    { name: "H-practice progress", description: "Reverse H-track alignment, clutch balance, and boundary discipline", sortOrder: 5 },
    { name: "Road-practice progress", description: "Town & highway driving around Changanassery", sortOrder: 6 },
    { name: "Traffic awareness", description: "Signage, right-of-way, pedestrian safety, and hazard anticipation", sortOrder: 7 },
    { name: "Driving confidence", description: "Independent decision-making under varied traffic conditions", sortOrder: 8 },
    { name: "Final readiness", description: "Mock RTO test readiness for H-track and road test", sortOrder: 9 },
  ];

  for (const cat of categories) {
    await prisma.trainingCategoryConfig.upsert({
      where: { name: cat.name },
      update: cat,
      create: cat,
    });
  }

  // Practice Types
  const practiceTypes = [
    {
      code: "H-PRACTICE",
      name: "H-Practice Track",
      sessionType: "H_PRACTICE" as const,
      description: "Dedicated H-track reverse alignment and clutch control practice.",
      defaultDurationMinutes: 45,
      maxCapacity: 1,
    },
    {
      code: "ROAD-PRACTICE",
      name: "Road Practice",
      sessionType: "ROAD_PRACTICE" as const,
      description: "On-road town and highway driving practice around Changanassery.",
      defaultDurationMinutes: 60,
      maxCapacity: 3,
    },
    {
      code: "BASICS",
      name: "Basic Vehicle Familiarisation",
      sessionType: "BASICS" as const,
      description: "Foundational controls, posture, mirrors, and initial clutch modulation.",
      defaultDurationMinutes: 45,
      maxCapacity: 2,
    },
    {
      code: "MOCK-TEST",
      name: "Mock RTO Test",
      sessionType: "MOCK_TEST" as const,
      description: "Full simulated RTO H-track and road test evaluation.",
      defaultDurationMinutes: 45,
      maxCapacity: 1,
    },
  ];

  for (const pt of practiceTypes) {
    await prisma.practiceType.upsert({
      where: { code: pt.code },
      update: pt,
      create: pt,
    });
  }

  // Courses
  const lmvCourse = await prisma.course.upsert({
    where: { code: "LMV-STD" },
    update: {},
    create: {
      code: "LMV-STD",
      name: "Light Motor Vehicle (Car) Training",
      vehicleCategory: "LMV",
      description: "Complete practical and road-safety training covering H-track precision and Changanassery road driving.",
      durationDays: 30,
      hPracticeSessions: 10,
      roadPracticeSessions: 15,
      feeAmount: 8500,
    },
  });

  const twoWheelerCourse = await prisma.course.upsert({
    where: { code: "MCWG-STD" },
    update: {},
    create: {
      code: "MCWG-STD",
      name: "Two-Wheeler (Gear & Gearless)",
      vehicleCategory: "TWO_WHEELER",
      description: "Balance, figure-8 track mastery, and urban traffic confidence.",
      durationDays: 15,
      hPracticeSessions: 8,
      roadPracticeSessions: 7,
      feeAmount: 3500,
    },
  });

  await prisma.course.upsert({
    where: { code: "LMV-MCWG" },
    update: {},
    create: {
      code: "LMV-MCWG",
      name: "Combined Car + Two-Wheeler Package",
      vehicleCategory: "LMV_MCWG",
      description: "Integrated training for both Light Motor Vehicle and Two-Wheeler licences.",
      durationDays: 40,
      hPracticeSessions: 16,
      roadPracticeSessions: 20,
      feeAmount: 11000,
    },
  });

  // Admin User
  await prisma.user.upsert({
    where: { email: "admin@veenadriving.in" },
    update: { userCode: "VDS-ADM-01" },
    create: {
      email: "admin@veenadriving.in",
      userCode: "VDS-ADM-01",
      phone: "9447000001",
      passwordHash: adminHash,
      fullName: "Veena Administrator",
      role: "ADMIN",
    },
  });

  // Instructors
  const inst1User = await prisma.user.upsert({
    where: { email: "rajesh@veenadriving.in" },
    update: { userCode: "VDS-INS-01" },
    create: {
      email: "rajesh@veenadriving.in",
      userCode: "VDS-INS-01",
      phone: "9447000011",
      passwordHash: instructorHash,
      fullName: "Rajesh Kumar",
      role: "INSTRUCTOR",
    },
  });

  const inst1 = await prisma.instructorProfile.upsert({
    where: { userId: inst1User.id },
    update: {},
    create: {
      userId: inst1User.id,
      instructorCode: "VDS-INS-01",
      experienceYears: 12,
      licenceNumber: "KL-33-20140018291",
      vehicleCategories: ["LMV", "LMV_MCWG"],
      specialisations: ["H-Track Precision", "Beginner Confidence", "Defensive Road Driving"],
      bio: "Senior LMV instructor with 12 years of experience guiding learners in Changanassery through H-practice and RTO road tests.",
      ratingAverage: 4.9,
      reviewCount: 2,
    },
  });

  const inst2User = await prisma.user.upsert({
    where: { email: "anitha@veenadriving.in" },
    update: { userCode: "VDS-INS-02" },
    create: {
      email: "anitha@veenadriving.in",
      userCode: "VDS-INS-02",
      phone: "9447000012",
      passwordHash: instructorHash,
      fullName: "Anitha Menon",
      role: "INSTRUCTOR",
    },
  });

  const inst2 = await prisma.instructorProfile.upsert({
    where: { userId: inst2User.id },
    update: {},
    create: {
      userId: inst2User.id,
      instructorCode: "VDS-INS-02",
      experienceYears: 8,
      licenceNumber: "KL-33-20180044120",
      vehicleCategories: ["LMV", "TWO_WHEELER"],
      specialisations: ["Two-Wheeler Balance", "City Traffic Navigation", "Women Learners"],
      bio: "Calm, methodical instructor specialising in first-time car and two-wheeler learners around Changanassery.",
      ratingAverage: 4.8,
      reviewCount: 1,
    },
  });

  // Vehicles
  const v1 = await prisma.vehicle.upsert({
    where: { registrationNumber: "KL-33-M-4821" },
    update: {},
    create: {
      registrationNumber: "KL-33-M-4821",
      makeModel: "Maruti Suzuki Swift (Dual Control)",
      vehicleType: "Hatchback",
      vehicleCategory: "LMV",
      assignedInstructorId: inst1.id,
      status: "IN_TRAINING",
      gpsTrackerId: "TRK-VDS-01",
      trackerProvider: "Installed GPS/SOS Unit",
    },
  });

  const v2 = await prisma.vehicle.upsert({
    where: { registrationNumber: "KL-33-N-1904" },
    update: {},
    create: {
      registrationNumber: "KL-33-N-1904",
      makeModel: "Hyundai Grand i10 Nios (Dual Control)",
      vehicleType: "Hatchback",
      vehicleCategory: "LMV",
      assignedInstructorId: inst2.id,
      status: "AVAILABLE",
      gpsTrackerId: "TRK-VDS-02",
      trackerProvider: "Installed GPS/SOS Unit",
    },
  });

  // Vehicle Trackers
  await prisma.vehicleTracker.upsert({
    where: { vehicleId: v1.id },
    update: {},
    create: {
      vehicleId: v1.id,
      deviceId: "TRK-VDS-01",
      provider: "Installed GPS/SOS Unit",
      status: "ACTIVE",
      lastPingAt: new Date(),
    },
  });

  await prisma.vehicleTracker.upsert({
    where: { vehicleId: v2.id },
    update: {},
    create: {
      vehicleId: v2.id,
      deviceId: "TRK-VDS-02",
      provider: "Installed GPS/SOS Unit",
      status: "ACTIVE",
      lastPingAt: new Date(),
    },
  });

  // Demo Vehicle Location (idempotent)
  const existingDemoLoc = await prisma.vehicleLocation.findFirst({
    where: { vehicleId: v1.id, isDemo: true },
  });
  if (!existingDemoLoc) {
    await prisma.vehicleLocation.create({
      data: {
        vehicleId: v1.id,
        latitude: 9.4426,
        longitude: 76.5364,
        speedKmh: 24,
        heading: 85,
        addressLabel: "Perunna Junction, Changanassery (DEMO)",
        trackingState: "LIVE",
        isDemo: true,
      },
    });
  }

  // Students
  const stu1User = await prisma.user.upsert({
    where: { email: "arjun.nair@example.com" },
    update: { userCode: "VDS-STU-001" },
    create: {
      email: "arjun.nair@example.com",
      userCode: "VDS-STU-001",
      phone: "9847000101",
      passwordHash: studentHash,
      fullName: "Arjun Nair",
      role: "STUDENT",
    },
  });

  const stu1 = await prisma.studentProfile.upsert({
    where: { userId: stu1User.id },
    update: {},
    create: {
      userId: stu1User.id,
      studentCode: "VDS-STU-001",
      status: "ACTIVE",
      address: "Perunna, Changanassery, Kerala",
      courseId: lmvCourse.id,
      assignedInstructorId: inst1.id,
      approvedAt: new Date(),
    },
  });

  const stu2User = await prisma.user.upsert({
    where: { email: "meera.thomas@example.com" },
    update: { userCode: "VDS-STU-002" },
    create: {
      email: "meera.thomas@example.com",
      userCode: "VDS-STU-002",
      phone: "9847000102",
      passwordHash: studentHash,
      fullName: "Meera Thomas",
      role: "STUDENT",
    },
  });

  await prisma.studentProfile.upsert({
    where: { userId: stu2User.id },
    update: {},
    create: {
      userId: stu2User.id,
      studentCode: "VDS-STU-002",
      status: "PENDING",
      address: "Vazhappally, Changanassery, Kerala",
      courseId: twoWheelerCourse.id,
    },
  });

  // Sample Booking + H-Practice Queue
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  await prisma.booking.upsert({
    where: { bookingCode: "BK-2026-001" },
    update: {},
    create: {
      bookingCode: "BK-2026-001",
      studentId: stu1.id,
      instructorId: inst1.id,
      vehicleId: v1.id,
      sessionType: "H_PRACTICE",
      scheduledDate: today,
      startTime: "07:00",
      endTime: "07:45",
      status: "CONFIRMED",
    },
  });

  // Sample Payment & Voucher
  const adminUser = await prisma.user.findUnique({ where: { email: "admin@veenadriving.in" } });
  if (adminUser) {
    const existingV1Assignment = await prisma.vehicleAssignment.findFirst({
      where: { vehicleId: v1.id, instructorId: inst1.id, isActive: true },
    });
    if (!existingV1Assignment) {
      await prisma.vehicleAssignment.create({
        data: {
          vehicleId: v1.id,
          instructorId: inst1.id,
          assignedById: adminUser.id,
          isActive: true,
          notes: "Primary LMV training vehicle assignment",
        },
      });
    }

    await prisma.voucher.upsert({
      where: { code: "VEENA-WELCOME-500" },
      update: {},
      create: {
        code: "VEENA-WELCOME-500",
        title: "New Enrollment Office Discount",
        description: "INR 500 office discount on full-package LMV or Combined courses.",
        discountType: "FIXED",
        discountValue: 500,
        minCourseFee: 8000,
        maxUses: 100,
        isActive: true,
      },
    });

    await prisma.voucher.upsert({
      where: { code: "VEENA-15K-REWARD" },
      update: {},
      create: {
        code: "VEENA-15K-REWARD",
        title: "15,000+ Package Discount",
        description: "Configurable office voucher for purchases or payments of INR 15,000 or more.",
        discountType: "FIXED",
        discountValue: 1000,
        minCourseFee: 15000,
        maxUses: 100,
        isActive: true,
      },
    });

    await prisma.paymentRecord.upsert({
      where: { receiptNumber: "VDS-RCP-0001" },
      update: {},
      create: {
        receiptNumber: "VDS-RCP-0001",
        studentId: stu1.id,
        amountPaid: 5000,
        totalCourseFee: 8500,
        paymentMethod: "UPI",
        transactionRef: "UPI-CHRY-991827",
        status: "PARTIAL",
        recordedById: adminUser.id,
        notes: "Initial office installment",
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

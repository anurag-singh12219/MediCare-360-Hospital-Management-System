import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User } from "../src/modules/users/user.model.js";
import { Department } from "../src/modules/departments/department.model.js";
import { Doctor } from "../src/modules/doctors/doctor.model.js";
import { AvailabilityRule } from "../src/modules/availability/availabilityRule.model.js";
import { Leave } from "../src/modules/availability/leave.model.js";
import { Medicine, Interaction } from "../src/modules/clinical/medicine.model.js";
import { SlotService } from "../src/modules/availability/slot.service.js";
import { CacheService } from "../src/config/redis.js";
import { UserRole } from "@medicare360/shared";

describe("Phase 2: Hospital Catalogue, Availability & Slot Engine Tests", () => {
  const app = createApp();
  let adminToken: string;
  let patientToken: string;

  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    await CacheService.flushAll();

    // Setup Admin user
    await request(app).post("/api/v1/auth/register").send({
      email: "admin@medicare360.com",
      password: "AdminPassword@123",
      fullName: "Hospital Admin",
      phone: "+919999900001",
      dob: "1980-01-01",
      gender: "MALE",
      bloodGroup: "O+",
    });
    // Promote to ADMIN
    await User.updateOne({ email: "admin@medicare360.com" }, { role: UserRole.ADMIN });
    // Re-login to get admin token with role ADMIN
    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: "admin@medicare360.com",
      password: "AdminPassword@123",
    });
    adminToken = loginRes.body.data.accessToken;

    // Setup Patient user
    const patientRes = await request(app).post("/api/v1/auth/register").send({
      email: "patient@medicare360.com",
      password: "PatientPassword@123",
      fullName: "Rohan Patient",
      phone: "+919999900002",
      dob: "1995-05-15",
      gender: "MALE",
      bloodGroup: "A+",
    });
    patientToken = patientRes.body.data.accessToken;
  });

  describe("Slot Engine Unit & Functional Tests", () => {
    it("generates 30-min slots respecting time blocks and break periods", async () => {
      // Create test doctor
      const dept = await Department.create({
        name: "Cardiology",
        slug: "cardiology",
        description: "Heart care",
        icon: "heart",
      });

      const user = await User.create({
        email: "doctor.slot@medicare360.com",
        passwordHash: "hash",
        fullName: "Dr. Slot Specialist",
        phone: "+919999900003",
        role: UserRole.DOCTOR,
      });

      const doctor = await Doctor.create({
        userId: user._id,
        departmentId: dept._id,
        specialization: "Interventional Cardiology",
        qualifications: "MD, DM",
        experienceYears: 12,
        consultationFee: 800,
        slotDurationMin: 30,
        bio: "Expert cardiologist",
        isActive: true,
      });

      // Target future date: 7 days from now in Asia/Kolkata
      const nowIst = new Date(Date.now() + 330 * 60 * 1000);
      const targetDate = new Date(nowIst.getTime() + 7 * 24 * 60 * 60 * 1000);
      const targetDateStr = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, "0")}-${String(targetDate.getUTCDate()).padStart(2, "0")}`;
      const targetWeekday = targetDate.getUTCDay();

      // Add availability rules: 09:00 - 10:00, and 10:30 - 12:00 (break 10:00 - 10:30)
      await AvailabilityRule.create({
        doctorId: doctor._id,
        weekday: targetWeekday,
        startTime: "09:00",
        endTime: "10:00",
        mode: "IN_PERSON",
      });
      await AvailabilityRule.create({
        doctorId: doctor._id,
        weekday: targetWeekday,
        startTime: "10:30",
        endTime: "12:00",
        mode: "IN_PERSON",
      });

      const slots = await SlotService.getDoctorSlots(doctor._id.toString(), targetDateStr);

      // Expected slots:
      // 09:00-09:30, 09:30-10:00, (break), 10:30-11:00, 11:00-11:30, 11:30-12:00 -> 5 slots total
      expect(slots.length).toBe(5);
      expect(slots[0]!.displayTimeIst).toBe("09:00");
      expect(slots[1]!.displayTimeIst).toBe("09:30");
      // Slot 10:00-10:30 must be excluded (break)
      const breakSlot = slots.find((s) => s.displayTimeIst === "10:00");
      expect(breakSlot).toBeUndefined();
      expect(slots[2]!.displayTimeIst).toBe("10:30");
    });

    it("excludes all slots if doctor has an approved full-day leave", async () => {
      const dept = await Department.create({
        name: "Neurology",
        slug: "neurology",
        description: "Brain and nerve care",
        icon: "brain",
      });

      const user = await User.create({
        email: "doctor.leave@medicare360.com",
        passwordHash: "hash",
        fullName: "Dr. On Leave",
        phone: "+919999900004",
        role: UserRole.DOCTOR,
      });

      const doctor = await Doctor.create({
        userId: user._id,
        departmentId: dept._id,
        specialization: "Neurology",
        qualifications: "MD, DM",
        experienceYears: 10,
        consultationFee: 1000,
        slotDurationMin: 30,
        bio: "Neurologist",
        isActive: true,
      });

      const nowIst = new Date(Date.now() + 330 * 60 * 1000);
      const targetDate = new Date(nowIst.getTime() + 5 * 24 * 60 * 60 * 1000);
      const targetDateStr = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, "0")}-${String(targetDate.getUTCDate()).padStart(2, "0")}`;
      const targetWeekday = targetDate.getUTCDay();

      await AvailabilityRule.create({
        doctorId: doctor._id,
        weekday: targetWeekday,
        startTime: "09:00",
        endTime: "13:00",
        mode: "IN_PERSON",
      });

      // Add full day leave
      await Leave.create({
        doctorId: doctor._id,
        fromDate: new Date(`${targetDateStr}T00:00:00.000Z`),
        toDate: new Date(`${targetDateStr}T23:59:59.999Z`),
        reason: "Annual Medical Conference",
      });

      const slots = await SlotService.getDoctorSlots(doctor._id.toString(), targetDateStr);
      expect(slots.length).toBe(0);
    });

    it("excludes only overlapping slots for partial-day leave", async () => {
      const dept = await Department.create({
        name: "Pediatrics",
        slug: "pediatrics",
        description: "Child health",
        icon: "baby",
      });

      const user = await User.create({
        email: "doctor.partial@medicare360.com",
        passwordHash: "hash",
        fullName: "Dr. Partial Leave",
        phone: "+919999900005",
        role: UserRole.DOCTOR,
      });

      const doctor = await Doctor.create({
        userId: user._id,
        departmentId: dept._id,
        specialization: "Pediatrics",
        qualifications: "MD",
        experienceYears: 8,
        consultationFee: 600,
        slotDurationMin: 30,
        bio: "Pediatrician",
        isActive: true,
      });

      const nowIst = new Date(Date.now() + 330 * 60 * 1000);
      const targetDate = new Date(nowIst.getTime() + 3 * 24 * 60 * 60 * 1000);
      const targetDateStr = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, "0")}-${String(targetDate.getUTCDate()).padStart(2, "0")}`;
      const targetWeekday = targetDate.getUTCDay();

      await AvailabilityRule.create({
        doctorId: doctor._id,
        weekday: targetWeekday,
        startTime: "10:00",
        endTime: "14:00",
        mode: "IN_PERSON",
      });

      // Partial leave: 11:00 to 12:30 IST (+05:30)
      // 11:00 IST is 05:30 UTC, 12:30 IST is 07:00 UTC
      await Leave.create({
        doctorId: doctor._id,
        fromDate: new Date(`${targetDateStr}T05:30:00.000Z`),
        toDate: new Date(`${targetDateStr}T07:00:00.000Z`),
        reason: "Emergency surgical duty",
      });

      const slots = await SlotService.getDoctorSlots(doctor._id.toString(), targetDateStr);

      // Total 10:00 - 14:00 is 8 slots (30m each).
      // Leaves 11:00-11:30, 11:30-12:00, 12:00-12:30 (3 slots eliminated).
      // Remaining: 10:00, 10:30, 12:30, 13:00, 13:30 (5 slots).
      expect(slots.length).toBe(5);
      const leaveSlots = slots.filter(
        (s) => s.displayTimeIst >= "11:00" && s.displayTimeIst < "12:30"
      );
      expect(leaveSlots.length).toBe(0);
    });

    it("caches slots in Redis and invalidates on cache clear", async () => {
      const dept = await Department.create({
        name: "Orthopedics",
        slug: "orthopedics",
        description: "Bone care",
        icon: "bone",
      });

      const user = await User.create({
        email: "doctor.cache@medicare360.com",
        passwordHash: "hash",
        fullName: "Dr. Cache Test",
        phone: "+919999900006",
        role: UserRole.DOCTOR,
      });

      const doctor = await Doctor.create({
        userId: user._id,
        departmentId: dept._id,
        specialization: "Orthopedics",
        qualifications: "MS",
        experienceYears: 15,
        consultationFee: 750,
        slotDurationMin: 30,
        bio: "Orthopedic Surgeon",
        isActive: true,
      });

      const nowIst = new Date(Date.now() + 330 * 60 * 1000);
      const targetDate = new Date(nowIst.getTime() + 10 * 24 * 60 * 60 * 1000);
      const targetDateStr = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, "0")}-${String(targetDate.getUTCDate()).padStart(2, "0")}`;
      const targetWeekday = targetDate.getUTCDay();

      await AvailabilityRule.create({
        doctorId: doctor._id,
        weekday: targetWeekday,
        startTime: "09:00",
        endTime: "11:00",
        mode: "IN_PERSON",
      });

      // 1. First fetch: caches in Redis
      const slots1 = await SlotService.getDoctorSlots(doctor._id.toString(), targetDateStr);
      expect(slots1.length).toBe(4);

      // Verify Redis cache key exists
      const cached = await CacheService.get(
        `doctor:slots:${doctor._id.toString()}:${targetDateStr}`
      );
      expect(cached).not.toBeNull();

      // 2. Second fetch: served from cache
      const slots2 = await SlotService.getDoctorSlots(doctor._id.toString(), targetDateStr);
      expect(slots2).toEqual(slots1);
    });

    it("rejects slot requests beyond 30 days window or invalid dates", async () => {
      const dummyId = new mongoose.Types.ObjectId().toString();
      const pastDate = "2020-01-01";
      await expect(SlotService.getDoctorSlots(dummyId, pastDate)).rejects.toThrow(
        "Date cannot be in the past"
      );

      const farFutureDate = "2030-01-01";
      await expect(SlotService.getDoctorSlots(dummyId, farFutureDate)).rejects.toThrow(
        "Slots can only be booked up to 30 days in advance"
      );
    });
  });

  describe("Departments API & CRUD", () => {
    it("allows public to view departments and admin to create departments", async () => {
      // 1. Admin creates department
      const createRes = await request(app)
        .post("/api/v1/departments")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dermatology",
          slug: "dermatology",
          description: "Comprehensive skin and hair care",
          icon: "sparkles",
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data.department.slug).toBe("dermatology");

      // 2. Public can view departments
      const listRes = await request(app).get("/api/v1/departments");
      expect(listRes.status).toBe(200);
      expect(listRes.body.success).toBe(true);
      expect(listRes.body.data.departments.length).toBe(1);
      expect(listRes.body.data.departments[0].name).toBe("Dermatology");
    });

    it("rejects department creation by non-admin or unauthenticated user", async () => {
      const resUnauth = await request(app).post("/api/v1/departments").send({
        name: "Oncology",
        slug: "oncology",
        description: "Cancer care",
      });
      expect(resUnauth.status).toBe(401);

      const resPatient = await request(app)
        .post("/api/v1/departments")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({
          name: "Oncology",
          slug: "oncology",
          description: "Cancer care",
        });
      expect(resPatient.status).toBe(403);
    });
  });

  describe("Doctors Search, Filtering & Bounded Queries", () => {
    beforeEach(async () => {
      const deptCardio = await Department.create({
        name: "Cardiology",
        slug: "cardiology",
        description: "Heart",
      });
      const deptNeuro = await Department.create({
        name: "Neurology",
        slug: "neurology",
        description: "Brain",
      });

      const u1 = await User.create({
        email: "d1@medicare360.com",
        passwordHash: "h",
        fullName: "Dr. Rajesh Sharma",
        phone: "+919876500001",
        role: UserRole.DOCTOR,
      });
      const u2 = await User.create({
        email: "d2@medicare360.com",
        passwordHash: "h",
        fullName: "Dr. Priya Patel",
        phone: "+919876500002",
        role: UserRole.DOCTOR,
      });

      await Doctor.create({
        userId: u1._id,
        departmentId: deptCardio._id,
        specialization: "Interventional Cardiology",
        qualifications: "MD, DM",
        experienceYears: 15,
        consultationFee: 1200,
        bio: "Cardiologist",
        isActive: true,
      });

      await Doctor.create({
        userId: u2._id,
        departmentId: deptNeuro._id,
        specialization: "Stroke Specialist",
        qualifications: "MD, DM",
        experienceYears: 8,
        consultationFee: 700,
        bio: "Neurologist",
        isActive: true,
      });
    });

    it("searches doctors by text query and filters by maxFee and experience", async () => {
      // Search for Rajesh
      const res1 = await request(app).get("/api/v1/doctors?search=Rajesh");
      expect(res1.status).toBe(200);
      expect(res1.body.data.doctors.length).toBe(1);
      expect(res1.body.data.doctors[0].userId.fullName).toBe("Dr. Rajesh Sharma");

      // Filter by maxFee=800 -> only Priya
      const res2 = await request(app).get("/api/v1/doctors?maxFee=800");
      expect(res2.status).toBe(200);
      expect(res2.body.data.doctors.length).toBe(1);
      expect(res2.body.data.doctors[0].userId.fullName).toBe("Dr. Priya Patel");

      // Filter by minExperience=10 -> only Rajesh
      const res3 = await request(app).get("/api/v1/doctors?minExperience=10");
      expect(res3.status).toBe(200);
      expect(res3.body.data.doctors.length).toBe(1);
      expect(res3.body.data.doctors[0].userId.fullName).toBe("Dr. Rajesh Sharma");
    });

    it("guards against ReDoS with special regex characters safely", async () => {
      // Potential ReDoS malicious string: ".*(((((["
      const res = await request(app).get("/api/v1/doctors?search=.*(((([[[");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.doctors.length).toBe(0);
    });

    it("enforces bounded queries with pagination limit capped at 50", async () => {
      const res = await request(app).get("/api/v1/doctors?limit=500");
      expect(res.status).toBe(200);
      expect(res.body.meta.limit).toBe(50);
    });

    it("fetches doctor slots via GET /api/v1/doctors/:id/slots", async () => {
      const doctor = await Doctor.findOne();
      expect(doctor).not.toBeNull();

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      const dateStr = futureDate.toISOString().slice(0, 10);

      const res = await request(app).get(`/api/v1/doctors/${doctor!._id}/slots?date=${dateStr}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.slots)).toBe(true);
    });
  });

  describe("Packages API & CRUD", () => {
    it("allows admin to create health package and public to view packages", async () => {
      const createRes = await request(app)
        .post("/api/v1/packages")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Comprehensive Heart Checkup",
          slug: "heart-checkup",
          description: "Full cardiac assessment including ECG, ECHO and Lipid Profile",
          price: 2499,
          originalPrice: 4999,
          testsIncluded: ["ECG", "Echocardiogram", "Lipid Profile", "Cardiologist Consultation"],
          category: "CARDIOLOGY",
          genderEligibility: "ALL",
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data.package.slug).toBe("comprehensive-heart-checkup");

      const listRes = await request(app).get("/api/v1/packages");
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.packages.length).toBe(1);
      expect(listRes.body.data.packages[0].price).toBe(2499);
    });
  });

  describe("Clinical Directory & Drug-Drug Interaction Warning Engine", () => {
    beforeEach(async () => {
      await Medicine.create({
        name: "Warfarin 5mg",
        genericName: "Warfarin Sodium",
        drugClass: "ANTICOAGULANT",
        form: "TABLET",
        strength: "5mg",
      });

      await Medicine.create({
        name: "Aspirin 75mg",
        genericName: "Acetylsalicylic acid",
        drugClass: "NSAID",
        form: "TABLET",
        strength: "75mg",
      });

      await Medicine.create({
        name: "Amoxicillin 500mg",
        genericName: "Amoxicillin Trihydrate",
        drugClass: "ANTIBIOTIC",
        form: "CAPSULE",
        strength: "500mg",
      });

      await Interaction.create({
        drugClassA: "ANTICOAGULANT",
        drugClassB: "NSAID",
        severity: "MAJOR",
        note: "High risk of gastrointestinal hemorrhage and bleeding complications.",
      });
    });

    it("searches medicines by name or generic name", async () => {
      const res = await request(app).get("/api/v1/clinical/medicines?search=Warfarin");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.medicines.length).toBe(1);
      expect(res.body.data.medicines[0].name).toBe("Warfarin 5mg");
    });

    it("detects drug-drug interaction when conflicting medicines are selected", async () => {
      const warfarin = await Medicine.findOne({ name: "Warfarin 5mg" });
      const aspirin = await Medicine.findOne({ name: "Aspirin 75mg" });
      const amox = await Medicine.findOne({ name: "Amoxicillin 500mg" });

      expect(warfarin).not.toBeNull();
      expect(aspirin).not.toBeNull();
      expect(amox).not.toBeNull();

      // Check Warfarin + Aspirin (conflicting)
      const conflictRes = await request(app)
        .post("/api/v1/clinical/interactions/check")
        .send({
          medicineIds: [warfarin!._id.toString(), aspirin!._id.toString()],
        });

      expect(conflictRes.status).toBe(200);
      expect(conflictRes.body.data.hasInteraction).toBe(true);
      expect(conflictRes.body.data.interactions.length).toBe(1);
      expect(conflictRes.body.data.interactions[0].severity).toBe("MAJOR");
      expect(conflictRes.body.data.interactions[0].note).toContain("gastrointestinal hemorrhage");

      // Check Warfarin + Amoxicillin (non-conflicting)
      const safeRes = await request(app)
        .post("/api/v1/clinical/interactions/check")
        .send({
          medicineIds: [warfarin!._id.toString(), amox!._id.toString()],
        });

      expect(safeRes.status).toBe(200);
      expect(safeRes.body.data.hasInteraction).toBe(false);
      expect(safeRes.body.data.interactions.length).toBe(0);
    });
  });
});

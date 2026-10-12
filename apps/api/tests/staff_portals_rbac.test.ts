import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User, IUser } from "../src/modules/users/user.model.js";
import { Patient, IPatient } from "../src/modules/patients/patient.model.js";
import { Department, IDepartment } from "../src/modules/departments/department.model.js";
import { Doctor, IDoctor } from "../src/modules/doctors/doctor.model.js";
import { Appointment } from "../src/modules/appointments/appointment.model.js";
import { AuditLog } from "../src/modules/audit/audit.model.js";
import {
  UserRole,
  AppointmentStatus,
  AppointmentType,
  AppointmentSource,
  BedStatus,
} from "@medicare360/shared";
import { signAccessToken } from "../src/modules/auth/token.util.js";

describe("Phase 8: Staff & Clinical Portals, Bed Management & RBAC Boundaries", () => {
  const app = createApp();

  let adminUser: IUser;
  let adminToken: string;

  let doctorUser: IUser;
  let doctor: IDoctor;
  let doctorToken: string;

  let receptionistUser: IUser;
  let receptionistToken: string;

  let patientUser: IUser;
  let patient: IPatient;
  let patientToken: string;

  let department: IDepartment;

  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    // 1. Create Admin
    adminUser = await User.create({
      email: "admin.super@medicare360.local",
      passwordHash: "hash123",
      fullName: "Super Admin",
      role: UserRole.ADMIN,
      isVerified: true,
      status: "ACTIVE",
    });
    adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: UserRole.ADMIN,
    });

    // 2. Create Department
    department = await Department.create({
      name: "General Medicine",
      slug: "general-medicine",
      description: "Primary & Internal Care",
      icon: "Stethoscope",
      isActive: true,
    });

    // 3. Create Doctor
    doctorUser = await User.create({
      email: "dr.kapoor@medicare360.local",
      passwordHash: "hash123",
      fullName: "Dr. Vikram Kapoor",
      role: UserRole.DOCTOR,
      isVerified: true,
      status: "ACTIVE",
    });
    doctor = await Doctor.create({
      userId: doctorUser._id,
      departmentId: department._id,
      specialization: "Internal Medicine",
      qualifications: "MBBS, MD",
      experienceYears: 12,
      consultationFee: 800,
      languages: ["English", "Hindi"],
      bio: "Senior physician",
      slotDurationMin: 15,
      rating: { average: 4.9, count: 80 },
      isActive: true,
    });
    doctorToken = signAccessToken({
      userId: doctorUser._id.toString(),
      email: doctorUser.email,
      role: UserRole.DOCTOR,
    });

    // 4. Create Receptionist
    receptionistUser = await User.create({
      email: "reception.desk@medicare360.local",
      passwordHash: "hash123",
      fullName: "Anita Sharma",
      role: UserRole.RECEPTIONIST,
      isVerified: true,
      status: "ACTIVE",
    });
    receptionistToken = signAccessToken({
      userId: receptionistUser._id.toString(),
      email: receptionistUser.email,
      role: UserRole.RECEPTIONIST,
    });

    // 5. Create Patient
    patientUser = await User.create({
      email: "patient.rohit@medicare360.local",
      passwordHash: "hash123",
      fullName: "Rohit Verma",
      role: UserRole.PATIENT,
      isVerified: true,
      status: "ACTIVE",
    });
    patient = await Patient.create({
      userId: patientUser._id,
      gender: "MALE",
      bloodGroup: "B+",
      allergies: ["Penicillin"],
      chronicConditions: ["Hypertension"],
    });
    patientToken = signAccessToken({
      userId: patientUser._id.toString(),
      email: patientUser.email,
      role: UserRole.PATIENT,
    });
  });

  describe("1. Role Boundaries & Strict RBAC Enforcement", () => {
    it("RECEPTIONIST is strictly denied access to Admin audit logs (403)", async () => {
      const res = await request(app)
        .get("/api/v1/audit")
        .set("Authorization", `Bearer ${receptionistToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("RECEPTIONIST is strictly denied access to Admin user management (403)", async () => {
      const res = await request(app)
        .get("/api/v1/admin/users")
        .set("Authorization", `Bearer ${receptionistToken}`);

      expect(res.status).toBe(403);
    });

    it("RECEPTIONIST is strictly denied access to Doctor encounter workflow (403)", async () => {
      const res = await request(app)
        .post("/api/v1/clinical/encounters/start")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: "64a000000000000000000001" });

      expect(res.status).toBe(403);
    });

    it("PATIENT is strictly denied access to Staff check-in endpoint (403)", async () => {
      const res = await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({ appointmentId: "64a000000000000000000001" });

      expect(res.status).toBe(403);
    });

    it("DOCTOR is denied access to user status toggle (403)", async () => {
      const res = await request(app)
        .patch(`/api/v1/admin/users/${patientUser._id}/status`)
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({ status: "SUSPENDED" });

      expect(res.status).toBe(403);
    });
  });

  describe("2. Receptionist OPD Desk Flow", () => {
    it("allows receptionist to check in a booked patient and issue atomic token", async () => {
      const tomorrow = new Date(Date.now() + 86400000);
      const appt = await Appointment.create({
        patientId: patient._id,
        doctorId: doctor._id,
        type: AppointmentType.CONSULT,
        startAt: tomorrow,
        endAt: new Date(tomorrow.getTime() + 15 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        source: AppointmentSource.ONLINE,
        createdBy: patientUser._id,
      });

      const res = await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: appt._id.toString() });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tokenNumber).toBe(1);
      expect(res.body.data.status).toBe("WAITING");

      // Verify appointment transitioned to CHECKED_IN
      const updatedAppt = await Appointment.findById(appt._id);
      expect(updatedAppt?.status).toBe(AppointmentStatus.CHECKED_IN);
    });

    it("allows receptionist to create walk-in booking with counter cash payment & invoice", async () => {
      const res = await request(app)
        .post("/api/v1/appointments/walkin")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({
          doctorId: doctor._id.toString(),
          patientId: patient._id.toString(),
          startAt: new Date(Date.now() + 3600000).toISOString(),
          paymentMethod: "CASH",
          amountPaid: 800,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.appointment.source).toBe(AppointmentSource.WALKIN);
    });
  });

  describe("3. Doctor Workspace & Consultation Controls", () => {
    it("allows doctor to fetch their queue board, call next, and manage ticket transitions", async () => {
      const today = new Date();
      const todayStr = today.toISOString().split("T")[0];

      const appt = await Appointment.create({
        patientId: patient._id,
        doctorId: doctor._id,
        type: AppointmentType.CONSULT,
        startAt: today,
        endAt: new Date(today.getTime() + 15 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        source: AppointmentSource.ONLINE,
        createdBy: patientUser._id,
      });

      // Check in
      const checkinRes = await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: appt._id.toString() });

      expect(checkinRes.status).toBe(201);
      const ticketId = checkinRes.body.data._id;

      // Doctor board lookup
      const boardRes = await request(app)
        .get(`/api/v1/queue/doctor/${doctor._id}?date=${todayStr}`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(boardRes.status).toBe(200);
      expect(boardRes.body.data.length).toBe(1);

      // Call Next
      const callNextRes = await request(app)
        .post("/api/v1/queue/call-next")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({ doctorId: doctor._id.toString() });

      expect(callNextRes.status).toBe(200);
      expect(callNextRes.body.data.status).toBe("CALLED");

      // Start Consultation
      const startRes = await request(app)
        .post(`/api/v1/queue/tickets/${ticketId}/start`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(startRes.status).toBe(200);
      expect(startRes.body.data.status).toBe("IN_CONSULT");

      // Finish Consultation
      const finishRes = await request(app)
        .post(`/api/v1/queue/tickets/${ticketId}/finish`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(finishRes.status).toBe(200);
      expect(finishRes.body.data.status).toBe("DONE");
    });

    it("allows doctor to query their own profile via GET /api/v1/doctors/me", async () => {
      const res = await request(app)
        .get("/api/v1/doctors/me")
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.doctor.specialization).toBe("Internal Medicine");
      expect(res.body.data.doctor.consultationFee).toBe(800);
    });
  });

  describe("4. Big-Screen Department Lobby Display", () => {
    it("returns active department tickets grouped by doctor for lobby kiosk screens", async () => {
      const res = await request(app).get(`/api/v1/queue/department/${department.slug}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.department.slug).toBe("general-medicine");
      expect(res.body.data.doctors.length).toBeGreaterThan(0);
      expect(res.body.data.doctors[0].doctorName).toBe("Dr. Vikram Kapoor");
    });
  });

  describe("5. Hospital Administrator Portal & Bed Management", () => {
    it("allows admin to inspect immutable audit logs with filters and pagination", async () => {
      // Create some audit entries
      await AuditLog.create({
        actorEmail: "dr.kapoor@medicare360.local",
        role: "DOCTOR",
        action: "RECORD_READ",
        resourceType: "RECORD",
        resourceId: "rec-001",
        at: new Date(),
      });

      const res = await request(app)
        .get("/api/v1/audit?action=RECORD_READ")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.logs.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.logs[0].action).toBe("RECORD_READ");
    });

    it("allows admin to view hospital beds and update bed occupancy status", async () => {
      // Fetch auto-seeded beds
      const bedsRes = await request(app)
        .get("/api/v1/beds")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(bedsRes.status).toBe(200);
      expect(bedsRes.body.success).toBe(true);
      expect(bedsRes.body.data.beds.length).toBeGreaterThan(0);

      const targetBed = bedsRes.body.data.beds.find(
        (b: { status: string }) => b.status === BedStatus.FREE
      );
      expect(targetBed).toBeDefined();

      // Admit patient to bed
      const updateRes = await request(app)
        .patch(`/api/v1/beds/${targetBed._id}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          status: BedStatus.OCCUPIED,
          patientName: "Siddharth Malhotra",
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.bed.status).toBe(BedStatus.OCCUPIED);
      expect(updateRes.body.data.bed.patientName).toBe("Siddharth Malhotra");

      // Verify audit log created
      const audit = await AuditLog.findOne({
        action: "BED_STATUS_UPDATED",
        resourceId: targetBed._id.toString(),
      });
      expect(audit).not.toBeNull();
    });

    it("allows admin to suspend a user and updates user status", async () => {
      const res = await request(app)
        .patch(`/api/v1/admin/users/${patientUser._id}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "SUSPENDED" });

      expect(res.status).toBe(200);
      expect(res.body.data.user.status).toBe("SUSPENDED");

      const updated = await User.findById(patientUser._id);
      expect(updated?.status).toBe("SUSPENDED");
    });

    it("allows admin to read and update hospital system settings", async () => {
      const getRes = await request(app).get("/api/v1/settings");
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.settings.gstPercentage).toBe(18);

      const updateRes = await request(app)
        .put("/api/v1/settings")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          clinicName: "MediCare 360 Apex Super Specialty Hospital",
          gstPercentage: 18,
          defaultSlotDurationMin: 20,
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.settings.clinicName).toBe(
        "MediCare 360 Apex Super Specialty Hospital"
      );
      expect(updateRes.body.data.settings.defaultSlotDurationMin).toBe(20);
    });
  });
});

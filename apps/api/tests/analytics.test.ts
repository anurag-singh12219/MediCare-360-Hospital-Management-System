import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User } from "../src/modules/users/user.model.js";
import { Doctor } from "../src/modules/doctors/doctor.model.js";
import { Patient } from "../src/modules/patients/patient.model.js";
import { Department } from "../src/modules/departments/department.model.js";
import { Appointment } from "../src/modules/appointments/appointment.model.js";
import { Invoice } from "../src/modules/invoices/invoice.model.js";
import { QueueTicket } from "../src/modules/queue/queueTicket.model.js";
import { signAccessToken } from "../src/modules/auth/token.util.js";
import { UserRole, AppointmentStatus, AppointmentType } from "@medicare360/shared";

const app = createApp();

describe("Phase 9: Analytics Dashboard & Aggregation Engine", () => {
  let adminToken: string;
  let receptionistToken: string;
  let patientToken: string;
  let testDoctorId: mongoose.Types.ObjectId;
  let testPatientId: mongoose.Types.ObjectId;
  let testDeptId: mongoose.Types.ObjectId;

  beforeAll(async () => {
    await setupTestDb();

    // 1. Create Department
    const dept = await Department.create({
      name: "Cardiology",
      slug: "cardiology",
      description: "Heart specialist care",
      icon: "Heart",
    });
    testDeptId = dept._id;

    // 2. Create Admin
    const adminUser = await User.create({
      fullName: "Admin Officer",
      email: "admin.analytics@medicare360.local",
      passwordHash: "hash",
      role: UserRole.ADMIN,
      isVerified: true,
    });
    adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: UserRole.ADMIN,
    });

    // 3. Create Receptionist
    const recepUser = await User.create({
      fullName: "Front Desk Staff",
      email: "recep.analytics@medicare360.local",
      passwordHash: "hash",
      role: UserRole.RECEPTIONIST,
      isVerified: true,
    });
    receptionistToken = signAccessToken({
      userId: recepUser._id.toString(),
      email: recepUser.email,
      role: UserRole.RECEPTIONIST,
    });

    // 4. Create Doctor
    const docUser = await User.create({
      fullName: "Dr. Arvind Sharma",
      email: "doctor.analytics@medicare360.local",
      passwordHash: "hash",
      role: UserRole.DOCTOR,
      isVerified: true,
    });
    const doctor = await Doctor.create({
      userId: docUser._id,
      departmentId: testDeptId,
      specialization: "Cardiology",
      qualifications: "MBBS, MD (Cardiology)",
      bio: "Senior consultant cardiologist with extensive clinical expertise.",
      experienceYears: 12,
      consultationFee: 1000,
      slotDurationMin: 30,
      isActive: true,
    });
    testDoctorId = doctor._id;

    // 5. Create Patient
    const patUser = await User.create({
      fullName: "Rohan Varma",
      email: "patient.analytics@medicare360.local",
      phone: "+919876543210",
      passwordHash: "hash",
      role: UserRole.PATIENT,
      isVerified: true,
    });
    patientToken = signAccessToken({
      userId: patUser._id.toString(),
      email: patUser.email,
      role: UserRole.PATIENT,
    });
    const patient = await Patient.create({
      userId: patUser._id,
      dateOfBirth: new Date("1988-06-15"),
      gender: "MALE",
      bloodGroup: "B+",
    });
    testPatientId = patient._id;

    // 6. Seed Sample Appointments
    const now = new Date();
    const pastAppt1 = await Appointment.create({
      doctorId: testDoctorId,
      patientId: testPatientId,
      startAt: new Date(now.getTime() - 24 * 3600000),
      endAt: new Date(now.getTime() - 24 * 3600000 + 30 * 60000),
      type: AppointmentType.IN_PERSON,
      status: AppointmentStatus.COMPLETED,
      fee: 1000,
      paymentStatus: "PAID",
      createdBy: adminUser._id,
    });

    await Appointment.create({
      doctorId: testDoctorId,
      patientId: testPatientId,
      startAt: new Date(now.getTime() - 48 * 3600000),
      endAt: new Date(now.getTime() - 48 * 3600000 + 30 * 60000),
      type: AppointmentType.IN_PERSON,
      status: AppointmentStatus.NO_SHOW,
      fee: 1000,
      paymentStatus: "PENDING",
      createdBy: adminUser._id,
    });

    // Upcoming Appointment with high no-show risk (unpaid, future lead time)
    await Appointment.create({
      doctorId: testDoctorId,
      patientId: testPatientId,
      startAt: new Date(now.getTime() + 72 * 3600000), // 3 days ahead
      endAt: new Date(now.getTime() + 72 * 3600000 + 30 * 60000),
      type: AppointmentType.IN_PERSON,
      status: AppointmentStatus.BOOKED,
      fee: 1000,
      paymentStatus: "PENDING",
      createdBy: adminUser._id,
    });

    // 7. Seed Sample Invoices
    await Invoice.create({
      invoiceNumber: "INV-ANALYTICS-001",
      appointmentId: pastAppt1._id,
      patientId: testPatientId,
      doctorId: testDoctorId,
      status: "PAID",
      lineItems: [
        {
          description: "Cardiology Specialist Consultation",
          quantity: 1,
          unitPrice: 1000,
          amount: 1000,
        },
      ],
      subtotal: 1000,
      taxRate: 0.18,
      taxAmount: 180,
      discount: 0,
      total: 1180,
      paidAt: new Date(now.getTime() - 24 * 3600000),
    });

    // 8. Seed QueueTicket
    await QueueTicket.create({
      appointmentId: pastAppt1._id,
      doctorId: testDoctorId,
      patientId: testPatientId,
      date: new Date().toISOString().slice(0, 10),
      tokenNumber: 1,
      status: "DONE",
      calledAt: new Date(now.getTime() - 24 * 3600000 + 10 * 60000),
      startedAt: new Date(now.getTime() - 24 * 3600000 + 12 * 60000),
      finishedAt: new Date(now.getTime() - 24 * 3600000 + 28 * 60000),
      durationMinutes: 16,
      createdAt: new Date(now.getTime() - 24 * 3600000),
    });
  });

  afterAll(async () => {
    await clearTestDb();
    await teardownTestDb();
  });

  describe("1. Strict RBAC Enforcement", () => {
    it("denies RECEPTIONIST from accessing analytics overview (403)", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/overview")
        .set("Authorization", `Bearer ${receptionistToken}`);

      expect(res.status).toBe(403);
    });

    it("denies PATIENT from accessing analytics overview (403)", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/overview")
        .set("Authorization", `Bearer ${patientToken}`);

      expect(res.status).toBe(403);
    });

    it("allows ADMIN full access to analytics overview (200)", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/overview")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.totalAppointments).toBe(3);
      expect(res.body.data.completedAppointments).toBe(1);
      expect(res.body.data.noShowCount).toBe(1);
      expect(res.body.data.totalRevenue).toBe(1180);
      expect(res.body.data.avgWaitTimeMinutes).toBeGreaterThan(0);
    });
  });

  describe("2. Aggregation Pipelines & Visual Analytics", () => {
    it("returns revenue trends grouped by date", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/revenue-trends")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data[0].revenue).toBe(1180);
    });

    it("returns department revenue distribution", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/department-revenue")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      const cardDept = res.body.data.find(
        (d: { departmentName: string }) => d.departmentName === "Cardiology"
      );
      expect(cardDept).toBeDefined();
    });

    it("returns status distribution with percentage share", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/status-distribution")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      const completed = res.body.data.find(
        (s: { status: string }) => s.status === AppointmentStatus.COMPLETED
      );
      expect(completed).toBeDefined();
    });

    it("returns 7x24 peak-hour heatmap cells", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/peak-hours")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBe(7 * 24); // 168 cells
    });

    it("returns doctor utilisation metrics", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/doctor-utilisation")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data[0].doctorId).toBe(testDoctorId.toString());
    });
  });

  describe("3. Transparent Heuristic No-Show Risk Engine", () => {
    it("computes transparent risk score and risk factors for upcoming bookings", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/no-show-risk")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      const atRisk = res.body.data[0];
      expect(atRisk.patientName).toBe("Rohan Varma");
      expect(atRisk.riskScore).toBeGreaterThan(0);
      expect(["LOW", "MEDIUM", "HIGH"]).toContain(atRisk.riskLevel);
      expect(Array.isArray(atRisk.riskFactors)).toBe(true);
      expect(atRisk.riskFactors.length).toBeGreaterThan(0);
    });
  });

  describe("4. CSV Data Export", () => {
    it("exports appointments in RFC 4180 CSV format", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/export?type=appointments")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toContain("text/csv");
      expect(res.text).toContain(
        "Appointment ID,Patient Name,Doctor,Date Time,Type,Status,Payment Status,Fee (INR)"
      );
      expect(res.text).toContain("Rohan Varma");
    });

    it("exports revenue trends in CSV format", async () => {
      const res = await request(app)
        .get("/api/v1/analytics/export?type=revenue")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toContain("text/csv");
      expect(res.text).toContain("Date,Revenue (INR),Invoices Count");
    });
  });
});

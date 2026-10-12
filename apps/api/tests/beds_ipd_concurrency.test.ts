import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User } from "../src/modules/users/user.model.js";
import { Bed } from "../src/modules/beds/bed.model.js";
import { BedService } from "../src/modules/beds/bed.service.js";
import { signAccessToken } from "../src/modules/auth/token.util.js";
import { UserRole, BedStatus } from "@medicare360/shared";

const app = createApp();

describe("Phase 10A: IPD Bed Management & Atomic Concurrency", () => {
  let adminToken: string;
  let receptionistToken: string;
  let patientToken: string;

  beforeAll(async () => {
    await setupTestDb();

    // 1. Create Admin User & Token
    const adminUser = await User.create({
      fullName: "Super Admin",
      email: "admin.ipd@medicare360.local",
      passwordHash: "hash123",
      role: UserRole.ADMIN,
      isVerified: true,
    });
    adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: UserRole.ADMIN,
    });

    // 2. Create Receptionist User & Token
    const receptionistUser = await User.create({
      fullName: "Reception Desk",
      email: "reception.ipd@medicare360.local",
      passwordHash: "hash123",
      role: UserRole.RECEPTIONIST,
      isVerified: true,
    });
    receptionistToken = signAccessToken({
      userId: receptionistUser._id.toString(),
      email: receptionistUser.email,
      role: UserRole.RECEPTIONIST,
    });

    // 3. Create Patient User & Token
    const patientUser = await User.create({
      fullName: "Patient Ramesh",
      email: "patient.ipd@medicare360.local",
      passwordHash: "hash123",
      role: UserRole.PATIENT,
      isVerified: true,
    });
    patientToken = signAccessToken({
      userId: patientUser._id.toString(),
      email: patientUser.email,
      role: UserRole.PATIENT,
    });

    // Seed initial beds
    await BedService.seedBedsIfEmpty();
  });

  afterAll(async () => {
    await clearTestDb();
    await teardownTestDb();
  });

  describe("1. Occupancy Stats & Listing", () => {
    it("fetches occupancy stats across hospital wards", async () => {
      const res = await request(app)
        .get("/api/v1/beds/stats")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.totalBeds).toBeGreaterThan(0);
      expect(res.body.data.occupiedBeds).toBeGreaterThan(0);
      expect(res.body.data.freeBeds).toBeGreaterThan(0);
      expect(Array.isArray(res.body.data.wardBreakdown)).toBe(true);
    });

    it("allows receptionist to view beds with optional ward filtering", async () => {
      const res = await request(app)
        .get("/api/v1/beds?ward=Intensive Care Unit (ICU)")
        .set("Authorization", `Bearer ${receptionistToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.beds)).toBe(true);
      res.body.data.beds.forEach((b: { ward: string }) => {
        expect(b.ward).toBe("Intensive Care Unit (ICU)");
      });
    });

    it("rejects unauthorized patient role from accessing bed operations (403)", async () => {
      const res = await request(app)
        .get("/api/v1/beds/stats")
        .set("Authorization", `Bearer ${patientToken}`);

      expect(res.status).toBe(403);
    });
  });

  describe("2. Atomic Admission Concurrency Race (Conflict-Free Guarantee)", () => {
    it("two simultaneous admissions to the exact same bed result in ONE success and ONE 409 Conflict", async () => {
      // Find a clean, FREE bed
      const targetBed = await Bed.findOne({ status: BedStatus.FREE });
      expect(targetBed).toBeDefined();
      const bedId = targetBed!._id.toString();

      // Launch 2 simultaneous admissions to the exact same bed
      const [res1, res2] = await Promise.all([
        request(app).post("/api/v1/beds/admit").set("Authorization", `Bearer ${adminToken}`).send({
          bedId,
          patientName: "Patient Contender A",
          patientPhone: "+91 9876543210",
          admissionReason: "Severe viral fever with dehydration",
        }),
        request(app)
          .post("/api/v1/beds/admit")
          .set("Authorization", `Bearer ${receptionistToken}`)
          .send({
            bedId,
            patientName: "Patient Contender B",
            patientPhone: "+91 9876543211",
            admissionReason: "Acute asthma flare-up",
          }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      // Exactly ONE must succeed (201) and ONE must fail with 409 Conflict!
      expect(statuses).toEqual([201, 409]);

      // Verify the winning admission in the database
      const updatedBed = await Bed.findById(bedId);
      expect(updatedBed?.status).toBe(BedStatus.OCCUPIED);
      expect(["Patient Contender A", "Patient Contender B"]).toContain(updatedBed?.patientName);
    });
  });

  describe("3. Inpatient Transfer & Ward Relocation", () => {
    it("atomically transfers patient to an available bed, marking previous bed as CLEANING", async () => {
      // Create a dedicated occupied source bed and a free target bed
      const sourceBed = await Bed.create({
        bedNumber: "TEST-SRC-01",
        ward: "General Ward A",
        dailyRate: 1500,
        status: BedStatus.FREE,
      });

      const targetBed = await Bed.create({
        bedNumber: "TEST-DST-02",
        ward: "Intensive Care Unit (ICU)",
        dailyRate: 6000,
        status: BedStatus.FREE,
      });

      // Admit to source bed
      const admitRes = await request(app)
        .post("/api/v1/beds/admit")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          bedId: sourceBed._id.toString(),
          patientName: "Transfer Test Patient",
          patientPhone: "+91 9998887776",
          admissionReason: "Observation required",
        });

      expect(admitRes.status).toBe(201);

      // Transfer to target bed
      const transferRes = await request(app)
        .post("/api/v1/beds/transfer")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fromBedId: sourceBed._id.toString(),
          toBedId: targetBed._id.toString(),
          reason: "Patient condition worsened; shifted to ICU for advanced monitoring",
        });

      expect(transferRes.status).toBe(200);
      expect(transferRes.body.success).toBe(true);

      // Verify source bed is now CLEANING
      const freshSource = await Bed.findById(sourceBed._id);
      expect(freshSource?.status).toBe(BedStatus.CLEANING);
      expect(freshSource?.patientName).toBeNull();

      // Verify target bed is now OCCUPIED with the patient
      const freshTarget = await Bed.findById(targetBed._id);
      expect(freshTarget?.status).toBe(BedStatus.OCCUPIED);
      expect(freshTarget?.patientName).toBe("Transfer Test Patient");

      // Verify transfer history in admission record
      expect(transferRes.body.data.admission.transfers.length).toBeGreaterThanOrEqual(1);
      expect(transferRes.body.data.admission.transfers[0].toWard).toBe("Intensive Care Unit (ICU)");
    });
  });

  describe("4. Discharge, Daily Bed Invoicing & Discharge Summary PDF", () => {
    it("discharges patient, generates final invoice with daily bed charges and streams PDF summary", async () => {
      // 1. Create bed with an admission from 3 days ago
      const bed = await Bed.create({
        bedNumber: "TEST-DISCHARGE-01",
        ward: "Deluxe Private Suite",
        dailyRate: 4500,
        status: BedStatus.FREE,
      });

      const admitRes = await request(app)
        .post("/api/v1/beds/admit")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          bedId: bed._id.toString(),
          patientName: "Discharge Patient Sunita",
          patientPhone: "+91 9123456789",
          admissionReason: "Post-operative recovery",
        });

      expect(admitRes.status).toBe(201);
      const admissionId = admitRes.body.data.admission._id;

      // 2. Perform discharge
      const dischargeRes = await request(app)
        .post("/api/v1/beds/discharge")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          bedId: bed._id.toString(),
          dischargeDiagnosis: "Post-op recovery complete, hemodynamically stable",
          dischargeNotes: "Wound clean and dry. Advised oral medications and rest.",
          followUpDate: "2026-10-25",
        });

      expect(dischargeRes.status).toBe(200);
      expect(dischargeRes.body.success).toBe(true);
      expect(dischargeRes.body.data.admission.status).toBe("DISCHARGED");
      expect(dischargeRes.body.data.admission.totalDays).toBeGreaterThanOrEqual(1);
      expect(dischargeRes.body.data.admission.totalBedCharges).toBeGreaterThanOrEqual(4500);

      // Verify generated final invoice
      const invoice = dischargeRes.body.data.invoice;
      expect(invoice).toBeDefined();
      expect(invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{5}$/);
      expect(invoice.subtotal).toBeGreaterThanOrEqual(4500);
      expect(invoice.taxRate).toBe(18);

      // Verify bed is marked for CLEANING
      const freshBed = await Bed.findById(bed._id);
      expect(freshBed?.status).toBe(BedStatus.CLEANING);
      expect(freshBed?.patientName).toBeNull();

      // 3. Mark bed as cleaned
      const cleanRes = await request(app)
        .patch(`/api/v1/beds/${bed._id}/clean`)
        .set("Authorization", `Bearer ${receptionistToken}`);

      expect(cleanRes.status).toBe(200);
      expect(cleanRes.body.data.bed.status).toBe(BedStatus.FREE);

      // 4. Download Discharge Summary PDF
      const pdfRes = await request(app)
        .get(`/api/v1/beds/admissions/${admissionId}/discharge-summary`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers["content-type"]).toContain("application/pdf");
      // Check PDF header signature (%PDF-)
      const pdfHeader = pdfRes.body.slice(0, 5).toString("utf-8");
      expect(pdfHeader).toBe("%PDF-");
    });
  });
});

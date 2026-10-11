import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import crypto from "crypto";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User } from "../src/modules/users/user.model.js";
import { Patient } from "../src/modules/patients/patient.model.js";
import { Department } from "../src/modules/departments/department.model.js";
import { Doctor, IDoctor } from "../src/modules/doctors/doctor.model.js";
import { Appointment } from "../src/modules/appointments/appointment.model.js";
import { Payment } from "../src/modules/payments/payment.model.js";
import { Invoice } from "../src/modules/invoices/invoice.model.js";
import { CounterService } from "../src/modules/counters/counter.service.js";
import { InvoiceService } from "../src/modules/invoices/invoice.service.js";
import { CacheService } from "../src/config/redis.js";
import { env } from "../src/config/env.js";
import { UserRole, AppointmentStatus, PaymentStatus } from "@medicare360/shared";
import { signAccessToken } from "../src/modules/auth/token.util.js";

describe("Phase 4: Payments, Billing, Invoices & Sequential Counters", () => {
  const app = createApp();
  let adminToken: string;
  let receptionistToken: string;
  let testDoctor: IDoctor;

  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    await CacheService.flushAll();

    // Create Department
    const dept = await Department.create({
      name: `Cardiology ${Date.now()}`,
      slug: `cardiology-${Date.now()}`,
      description: "Heart Care",
    });

    // Create Doctor
    const docUser = await User.create({
      email: `doctor.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Dr. Siddharth Rao",
      phone: "+919811000001",
      role: UserRole.DOCTOR,
    });

    testDoctor = await Doctor.create({
      userId: docUser._id,
      departmentId: dept._id,
      specialization: "Cardiology",
      qualifications: "MBBS, MD, DM",
      experienceYears: 12,
      consultationFee: 1000,
      slotDurationMin: 30,
      bio: "Senior Interventional Cardiologist",
      isActive: true,
    });

    // Create Admin Token
    const adminUser = await User.create({
      email: `admin.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Hospital Admin",
      phone: "+919811000002",
      role: UserRole.ADMIN,
    });
    adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      role: UserRole.ADMIN,
      email: adminUser.email,
    });

    // Create Receptionist Token
    const recUser = await User.create({
      email: `reception.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Receptionist Anjali",
      phone: "+919811000003",
      role: UserRole.RECEPTIONIST,
    });
    receptionistToken = signAccessToken({
      userId: recUser._id.toString(),
      role: UserRole.RECEPTIONIST,
      email: recUser.email,
    });
  });

  async function createPatient(suffix: string) {
    const user = await User.create({
      email: `patient_${suffix}_${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: `Patient ${suffix}`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 90000000)}`,
      role: UserRole.PATIENT,
      status: "ACTIVE",
    });
    const patient = await Patient.create({
      userId: user._id,
      dob: new Date("1992-05-15"),
      gender: "FEMALE",
      bloodGroup: "B+",
    });
    const token = signAccessToken({
      userId: user._id.toString(),
      role: UserRole.PATIENT,
      email: user.email,
    });
    return { user, patient, token };
  }

  describe("Atomic Sequential Counters (Gap-Free Uniqueness)", () => {
    it("generates 20 unique, strictly consecutive invoice numbers under parallel creation", async () => {
      const year = new Date().getFullYear();
      const promises = Array.from({ length: 20 }, () => CounterService.getNextInvoiceNumber(year));

      const invoiceNumbers = await Promise.all(promises);

      // 1. All 20 must be unique
      const uniqueSet = new Set(invoiceNumbers);
      expect(uniqueSet.size).toBe(20);

      // 2. Extract numeric suffixes and sort them
      const numbers = invoiceNumbers
        .map((num) => parseInt(num.split("-")[2]!, 10))
        .sort((a, b) => a - b);

      // 3. Must be strictly consecutive without any gaps
      for (let i = 0; i < numbers.length; i++) {
        expect(numbers[i]).toBe(i + 1);
      }
    });
  });

  describe("Automatic Invoice Generation & Walkin Billing", () => {
    it("automatically generates an invoice with status PAID when a walk-in booking is completed", async () => {
      const { patient } = await createPatient("walkin1");
      const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const walkinRes = await request(app)
        .post("/api/v1/appointments/walkin")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({
          doctorId: testDoctor._id.toString(),
          patientId: patient._id.toString(),
          startAt,
          type: "CONSULT",
          paymentMethod: "CASH",
          amountPaid: 1000,
        });

      expect(walkinRes.status).toBe(201);
      const apptId = walkinRes.body.data.appointment.id;

      // Verify invoice was created in DB
      const invoice = await Invoice.findOne({ appointmentId: apptId });
      expect(invoice).not.toBeNull();
      expect(invoice!.status).toBe("PAID");
      expect(invoice!.total).toBe(1000);
      expect(invoice!.invoiceNumber).toMatch(/^INV-\d{4}-\d{5}$/);
      expect(invoice!.lineItems.length).toBe(1);
      expect(invoice!.lineItems[0]!.amount).toBe(1000);
    });
  });

  describe("PDF Receipt Generation & Verification", () => {
    it("generates a valid PDF buffer with %PDF- header and streams download via HTTP", async () => {
      const { patient, token } = await createPatient("pdf1");

      const invoice = await InvoiceService.createInvoice({
        patientId: patient._id.toString(),
        doctorId: testDoctor._id.toString(),
        lineItems: [
          {
            description: "Consultation Fee (Cardiology)",
            quantity: 1,
            unitPrice: 1000,
            amount: 1000,
          },
        ],
        taxRate: 0,
        discount: 100,
      });

      // 1. Direct PDF buffer generation test
      const { buffer, filename } = await InvoiceService.getPdfBuffer(invoice._id.toString());
      expect(buffer).toBeInstanceOf(Buffer);
      expect(buffer.length).toBeGreaterThan(1000);
      expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
      expect(filename).toBe(`${invoice.invoiceNumber}.pdf`);

      // 2. HTTP download endpoint test
      const res = await request(app)
        .get(`/api/v1/invoices/${invoice._id}/pdf`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      expect(res.headers["content-disposition"]).toContain(invoice.invoiceNumber);
      expect(res.body).toBeInstanceOf(Buffer);
      expect(res.body.subarray(0, 5).toString()).toBe("%PDF-");
    });

    it("allows public QR verification of an authentic invoice and rejects unknown numbers", async () => {
      const { patient } = await createPatient("qr1");

      const invoice = await InvoiceService.createInvoice({
        patientId: patient._id.toString(),
        doctorId: testDoctor._id.toString(),
        lineItems: [
          {
            description: "Health Checkup",
            quantity: 1,
            unitPrice: 1500,
            amount: 1500,
          },
        ],
      });

      // Valid QR scan verification
      const verifyRes = await request(app).get(`/api/v1/verify/invoice/${invoice.invoiceNumber}`);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.isValid).toBe(true);
      expect(verifyRes.body.data.invoiceNumber).toBe(invoice.invoiceNumber);
      expect(verifyRes.body.data.total).toBe(1500);
      expect(verifyRes.body.data.hospital).toBe("MediCare 360 Hospital & Healthcare");

      // Invalid QR scan verification
      const notFoundRes = await request(app).get("/api/v1/verify/invoice/INV-9999-99999");
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.success).toBe(false);
    });
  });

  describe("Ownership Access Control", () => {
    it("allows Patient A to access their invoice, but forbids Patient B with 403 Forbidden", async () => {
      const patientA = await createPatient("userA");
      const patientB = await createPatient("userB");

      const invoiceA = await InvoiceService.createInvoice({
        patientId: patientA.patient._id.toString(),
        lineItems: [
          { description: "Echo Cardiography", quantity: 1, unitPrice: 2000, amount: 2000 },
        ],
      });

      // Patient A fetches own invoice
      const resA = await request(app)
        .get(`/api/v1/invoices/${invoiceA._id}`)
        .set("Authorization", `Bearer ${patientA.token}`);
      expect(resA.status).toBe(200);
      expect(resA.body.data.invoice.invoiceNumber).toBe(invoiceA.invoiceNumber);

      // Patient B attempts to fetch Patient A's invoice
      const resB = await request(app)
        .get(`/api/v1/invoices/${invoiceA._id}`)
        .set("Authorization", `Bearer ${patientB.token}`);
      expect(resB.status).toBe(403);
      expect(resB.body.error.code).toBe("FORBIDDEN");

      // Patient B attempts to download Patient A's invoice PDF
      const pdfResB = await request(app)
        .get(`/api/v1/invoices/${invoiceA._id}/pdf`)
        .set("Authorization", `Bearer ${patientB.token}`);
      expect(pdfResB.status).toBe(403);

      // Admin can view Patient A's invoice
      const adminRes = await request(app)
        .get(`/api/v1/invoices/${invoiceA._id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
    });
  });

  describe("Late Payment Racing with Hold Expiration", () => {
    it("Case A: reactivates appointment to BOOKED and creates invoice if slot is still unbooked", async () => {
      const { patient } = await createPatient("lateA");
      const startAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

      // Create an expired/cancelled appointment
      const appt = await Appointment.create({
        patientId: patient._id,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.CANCELLED,
        cancellationReason: "Slot hold expired after 5 minutes",
        createdBy: patient.userId,
      });

      const orderId = `order_late_${Date.now()}`;
      const paymentId = `pay_late_${Date.now()}`;

      await Payment.create({
        appointmentId: appt._id,
        patientId: patient._id,
        amount: 1000,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.PENDING,
        razorpayOrderId: orderId,
      });

      // Construct simulated webhook payload for payment.captured
      const webhookPayload = {
        id: `evt_${Date.now()}`,
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: orderId,
              amount: 100000, // 1000 INR in paise
            },
          },
        },
      };

      const rawBody = JSON.stringify(webhookPayload);
      const signature = crypto
        .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
        .update(rawBody)
        .digest("hex");

      const webhookRes = await request(app)
        .post("/api/v1/payments/webhook")
        .set("x-razorpay-signature", signature)
        .send(webhookPayload);

      expect(webhookRes.status).toBe(200);

      // Assert appointment re-activated to BOOKED
      const updatedAppt = await Appointment.findById(appt._id);
      expect(updatedAppt!.status).toBe(AppointmentStatus.BOOKED);
      expect(updatedAppt!.cancellationReason).toBeNull();

      // Assert invoice was generated
      const invoice = await Invoice.findOne({ appointmentId: appt._id });
      expect(invoice).not.toBeNull();
      expect(invoice!.status).toBe("PAID");
    });

    it("Case B: automatically refunds 100% when slot was rebooked by another patient before payment capture", async () => {
      const patient1 = await createPatient("lateB1");
      const patient2 = await createPatient("lateB2");
      const startAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

      // Patient 1 hold expired and cancelled
      const appt1 = await Appointment.create({
        patientId: patient1.patient._id,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.CANCELLED,
        cancellationReason: "Slot hold expired after 5 minutes",
        createdBy: patient1.patient.userId,
      });

      const orderId = `order_conflict_${Date.now()}`;
      const paymentId = `pay_conflict_${Date.now()}`;

      const payment1 = await Payment.create({
        appointmentId: appt1._id,
        patientId: patient1.patient._id,
        amount: 1000,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.PENDING,
        razorpayOrderId: orderId,
      });

      // Meanwhile, Patient 2 snapped up the exact same slot!
      await Appointment.create({
        patientId: patient2.patient._id,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        createdBy: patient2.patient.userId,
      });

      // Now Patient 1's late webhook arrives
      const webhookPayload = {
        id: `evt_conflict_${Date.now()}`,
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: orderId,
              amount: 100000,
            },
          },
        },
      };

      const rawBody = JSON.stringify(webhookPayload);
      const signature = crypto
        .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
        .update(rawBody)
        .digest("hex");

      const webhookRes = await request(app)
        .post("/api/v1/payments/webhook")
        .set("x-razorpay-signature", signature)
        .send(webhookPayload);

      expect(webhookRes.status).toBe(200);

      // Assert payment was automatically REFUNDED
      const updatedPayment = await Payment.findById(payment1._id);
      expect(updatedPayment!.status).toBe(PaymentStatus.REFUNDED);
      expect((updatedPayment!.metadata as Record<string, unknown>)?.raceResolved).toBe(
        "AUTOMATIC_REFUND_SLOT_TAKEN"
      );

      // Appt 1 remains cancelled
      const updatedAppt1 = await Appointment.findById(appt1._id);
      expect(updatedAppt1!.status).toBe(AppointmentStatus.CANCELLED);
    });
  });

  describe("Stale Payment Reconciliation", () => {
    it("allows Admin to trigger reconciliation which marks stale pending transactions as FAILED", async () => {
      const { patient } = await createPatient("recon1");

      // Create a stale pending payment created 30 minutes ago
      const stalePayment = await Payment.create({
        patientId: patient._id,
        amount: 800,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.PENDING,
        razorpayOrderId: `order_stale_${Date.now()}`,
        createdAt: new Date(Date.now() - 30 * 60 * 1000),
      });

      // Trigger reconcile as Admin
      const res = await request(app)
        .post("/api/v1/payments/reconcile")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.reconciledCount).toBeGreaterThanOrEqual(1);

      const refreshed = await Payment.findById(stalePayment._id);
      expect(refreshed!.status).toBe(PaymentStatus.FAILED);
    });

    it("rejects non-admin from accessing reconcile endpoint with 403 Forbidden", async () => {
      const { token } = await createPatient("reconUser");

      const res = await request(app)
        .post("/api/v1/payments/reconcile")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(403);
    });
  });
});

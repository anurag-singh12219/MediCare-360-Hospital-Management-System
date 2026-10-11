import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User } from "../src/modules/users/user.model.js";
import { Patient } from "../src/modules/patients/patient.model.js";
import { Department, IDepartment } from "../src/modules/departments/department.model.js";
import { Doctor, IDoctor } from "../src/modules/doctors/doctor.model.js";
import { Appointment } from "../src/modules/appointments/appointment.model.js";
import { Payment, ProcessedWebhook } from "../src/modules/payments/payment.model.js";
import { Waitlist } from "../src/modules/waitlist/waitlist.model.js";
import { HoldExpiryService } from "../src/modules/appointments/holdExpiry.service.js";
import { AppointmentService } from "../src/modules/appointments/appointment.service.js";
import { CacheService } from "../src/config/redis.js";
import { UserRole, AppointmentStatus, PaymentStatus } from "@medicare360/shared";
import { signAccessToken } from "../src/modules/auth/token.util.js";

describe("Phase 3: Appointments, Conflict-Free Booking Engine & Payments", () => {
  const app = createApp();
  let receptionistToken: string;
  let testDoctor: IDoctor;
  let testDepartment: IDepartment;

  beforeAll(async () => {
    await setupTestDb();
    await Appointment.syncIndexes();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    await CacheService.flushAll();

    // Create Department
    testDepartment = await Department.create({
      name: `Cardiology ${Date.now()}`,
      slug: `cardiology-${Date.now()}`,
      description: "Heart Care",
    });

    // Create Doctor
    const docUser = await User.create({
      email: `doc.test.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Dr. Aakash Verma",
      phone: "+919999000001",
      role: UserRole.DOCTOR,
    });

    testDoctor = await Doctor.create({
      userId: docUser._id,
      departmentId: testDepartment._id,
      specialization: "Cardiology",
      qualifications: "MBBS, MD",
      experienceYears: 10,
      consultationFee: 800,
      slotDurationMin: 30,
      bio: "Cardiologist",
      isActive: true,
    });

    // Create Receptionist user & token directly
    const recUser = await User.create({
      email: `reception.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Receptionist Priya",
      phone: "+919999000002",
      role: UserRole.RECEPTIONIST,
    });
    receptionistToken = signAccessToken({
      userId: recUser._id.toString(),
      role: UserRole.RECEPTIONIST,
      email: recUser.email,
    });
  });

  async function createPatientWithToken(
    index: number
  ): Promise<{ token: string; userId: string; patientId: string }> {
    const user = await User.create({
      email: `patient_${index}_${Date.now()}_${Math.random()}@medicare360.com`,
      passwordHash: "hash",
      fullName: `Patient ${index}`,
      phone: `+9198${String(index).padStart(8, "0")}`,
      role: UserRole.PATIENT,
      status: "ACTIVE",
    });
    const patient = await Patient.create({
      userId: user._id,
      dob: new Date("1995-01-01"),
      gender: "MALE",
      bloodGroup: "O+",
    });
    const token = signAccessToken({
      userId: user._id.toString(),
      role: UserRole.PATIENT,
      email: user.email,
    });
    return {
      token,
      userId: user._id.toString(),
      patientId: patient._id.toString(),
    };
  }

  describe("50-Way Concurrent Reservation Test (Conflict-Free Guarantee)", () => {
    it("allows EXACTLY ONE reservation and rejects 49 with HTTP 409 Conflict", async () => {
      // 1. Create 50 distinct patient accounts
      const patients = await Promise.all(
        Array.from({ length: 50 }, (_, i) => createPatientWithToken(i + 1))
      );

      // Target slot: 7 days from now at 10:00:00 UTC
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + 7);
      targetDate.setUTCHours(10, 0, 0, 0);
      const targetSlotIso = targetDate.toISOString();

      // 2. Fire 50 simultaneous concurrent hold requests
      const holdPromises = patients.map((patient) =>
        request(app)
          .post("/api/v1/appointments/hold")
          .set("Authorization", `Bearer ${patient.token}`)
          .send({
            doctorId: testDoctor._id.toString(),
            startAt: targetSlotIso,
            type: "CONSULT",
          })
      );

      const responses = await Promise.all(holdPromises);

      // 3. Analyze status codes
      const successResponses = responses.filter((r) => r.status === 201);
      const conflictResponses = responses.filter((r) => r.status === 409);

      // CRITICAL ASSERTION: Exactly 1 succeeds, exactly 49 are rejected with 409 Conflict
      expect(successResponses.length).toBe(1);
      expect(conflictResponses.length).toBe(49);

      // Check success response body
      expect(successResponses[0]!.body.success).toBe(true);
      expect(successResponses[0]!.body.data.appointment.status).toBe(AppointmentStatus.HELD);

      // Check conflict response body
      expect(conflictResponses[0]!.body.success).toBe(false);
      expect(conflictResponses[0]!.body.error.code).toBe("CONFLICT");

      // Check Database: exactly ONE appointment document exists for that slot
      const appointmentsInDb = await Appointment.find({
        doctorId: testDoctor._id,
        startAt: targetDate,
      });
      expect(appointmentsInDb.length).toBe(1);
    }, 30000);
  });

  describe("Hold Expiration & Background Sweep", () => {
    it("releases expired holds and marks them CANCELLED", async () => {
      const { patientId, userId } = await createPatientWithToken(101);

      const pastStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const pastHoldExpiry = new Date(Date.now() - 60 * 1000); // Expired 1 minute ago

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt: pastStart,
        endAt: new Date(pastStart.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.HELD,
        holdExpiresAt: pastHoldExpiry,
        createdBy: userId,
      });

      const released = await HoldExpiryService.sweepExpiredHolds();
      expect(released).toBe(1);

      const updated = await Appointment.findById(appt._id);
      expect(updated!.status).toBe(AppointmentStatus.CANCELLED);
      expect(updated!.cancellationReason).toContain("Slot hold expired");
    });
  });

  describe("Appointment Lifecycle State Machine", () => {
    it("enforces valid transitions: HELD -> BOOKED -> CHECKED_IN -> IN_CONSULT -> COMPLETED", async () => {
      const { patientId, userId } = await createPatientWithToken(201);
      const startAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.HELD,
        holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdBy: userId,
      });

      // 1. Transition HELD -> BOOKED
      let updated = await AppointmentService.transitionStatus(
        appt._id.toString(),
        AppointmentStatus.BOOKED
      );
      expect(updated.status).toBe(AppointmentStatus.BOOKED);

      // 2. Transition BOOKED -> CHECKED_IN
      updated = await AppointmentService.transitionStatus(
        appt._id.toString(),
        AppointmentStatus.CHECKED_IN
      );
      expect(updated.status).toBe(AppointmentStatus.CHECKED_IN);

      // 3. Transition CHECKED_IN -> IN_CONSULT
      updated = await AppointmentService.transitionStatus(
        appt._id.toString(),
        AppointmentStatus.IN_CONSULT
      );
      expect(updated.status).toBe(AppointmentStatus.IN_CONSULT);

      // 4. Transition IN_CONSULT -> COMPLETED
      updated = await AppointmentService.transitionStatus(
        appt._id.toString(),
        AppointmentStatus.COMPLETED
      );
      expect(updated.status).toBe(AppointmentStatus.COMPLETED);
    });

    it("rejects invalid status transitions with 400 Bad Request", async () => {
      const { patientId, userId } = await createPatientWithToken(202);
      const startAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.HELD,
        holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdBy: userId,
      });

      // Invalid: HELD directly to COMPLETED
      await expect(
        AppointmentService.transitionStatus(appt._id.toString(), AppointmentStatus.COMPLETED)
      ).rejects.toThrow("Invalid appointment status transition");
    });
  });

  describe("Walk-in Bookings (Receptionist RBAC)", () => {
    it("allows Receptionist to create direct walk-in booking with cash payment", async () => {
      const { patientId } = await createPatientWithToken(301);
      const startAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

      const res = await request(app)
        .post("/api/v1/appointments/walkin")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({
          doctorId: testDoctor._id.toString(),
          patientId,
          startAt,
          type: "CONSULT",
          paymentMethod: "CASH",
          amountPaid: 800,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.appointment.status).toBe(AppointmentStatus.BOOKED);
      expect(res.body.data.appointment.source).toBe("WALKIN");

      // Verify cash payment record created
      const payment = await Payment.findOne({ appointmentId: res.body.data.appointment.id });
      expect(payment).not.toBeNull();
      expect(payment!.amount).toBe(800);
      expect(payment!.status).toBe(PaymentStatus.COMPLETED);
    });

    it("rejects patient from accessing walk-in booking endpoint with 403 Forbidden", async () => {
      const { token, patientId } = await createPatientWithToken(302);
      const startAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

      const res = await request(app)
        .post("/api/v1/appointments/walkin")
        .set("Authorization", `Bearer ${token}`)
        .send({
          doctorId: testDoctor._id.toString(),
          patientId,
          startAt,
          amountPaid: 800,
        });

      expect(res.status).toBe(403);
    });
  });

  describe("Cancellation & Tiered Refund Policy", () => {
    it("gives 100% refund when cancelled > 24 hours in advance", async () => {
      const { patientId, userId, token } = await createPatientWithToken(401);
      const startAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours away

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        createdBy: userId,
      });

      await Payment.create({
        appointmentId: appt._id,
        patientId,
        amount: 800,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.COMPLETED,
        razorpayPaymentId: "pay_test_12345",
      });

      const res = await request(app)
        .post(`/api/v1/appointments/${appt._id}/cancel`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Travelling out of city" });

      expect(res.status).toBe(200);
      expect(res.body.data.refundPercentage).toBe(100);
      expect(res.body.data.refundAmount).toBe(800);
      expect(res.body.data.appointment.status).toBe(AppointmentStatus.CANCELLED);
    });

    it("gives 50% refund when cancelled between 2 and 24 hours in advance", async () => {
      const { patientId, userId, token } = await createPatientWithToken(402);
      const startAt = new Date(Date.now() + 10 * 60 * 60 * 1000); // 10 hours away

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        createdBy: userId,
      });

      await Payment.create({
        appointmentId: appt._id,
        patientId,
        amount: 800,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.COMPLETED,
        razorpayPaymentId: "pay_test_67890",
      });

      const res = await request(app)
        .post(`/api/v1/appointments/${appt._id}/cancel`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Meeting rescheduled" });

      expect(res.status).toBe(200);
      expect(res.body.data.refundPercentage).toBe(50);
      expect(res.body.data.refundAmount).toBe(400);
    });

    it("gives 0% refund when cancelled < 2 hours in advance", async () => {
      const { patientId, userId, token } = await createPatientWithToken(403);
      const startAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour away

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        createdBy: userId,
      });

      await Payment.create({
        appointmentId: appt._id,
        patientId,
        amount: 800,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.COMPLETED,
        razorpayPaymentId: "pay_test_11111",
      });

      const res = await request(app)
        .post(`/api/v1/appointments/${appt._id}/cancel`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Emergency cancellation" });

      expect(res.status).toBe(200);
      expect(res.body.data.refundPercentage).toBe(0);
      expect(res.body.data.refundAmount).toBe(0);
    });
  });

  describe("Razorpay Order Generation & Signature Verification", () => {
    it("creates server-calculated order matching doctor fee in paise", async () => {
      const { token, patientId, userId } = await createPatientWithToken(501);
      const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.HELD,
        holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdBy: userId,
      });

      const res = await request(app)
        .post("/api/v1/payments/create-order")
        .set("Authorization", `Bearer ${token}`)
        .send({ appointmentId: appt._id.toString() });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.amount).toBe(80000); // 800 INR = 80000 paise
      expect(res.body.data.currency).toBe("INR");
      expect(res.body.data.orderId).toBeDefined();
    });

    it("verifies valid payment signature and marks appointment BOOKED", async () => {
      const { token, patientId, userId } = await createPatientWithToken(502);
      const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.HELD,
        holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdBy: userId,
      });

      const orderId = "order_test_99999";
      const paymentId = "pay_test_99999";
      const validSignature = "mock_signature_valid";

      const res = await request(app)
        .post("/api/v1/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          appointmentId: appt._id.toString(),
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: validSignature,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.appointment.status).toBe(AppointmentStatus.BOOKED);
    });
  });

  describe("Webhook Idempotency & Replay Attack Defense", () => {
    it("processes webhook once and ignores duplicate replay attempts", async () => {
      const { patientId, userId } = await createPatientWithToken(601);
      const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const appt = await Appointment.create({
        patientId,
        doctorId: testDoctor._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.HELD,
        holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdBy: userId,
      });

      const orderId = "order_webhook_123";
      await Payment.create({
        appointmentId: appt._id,
        patientId,
        amount: 800,
        currency: "INR",
        provider: "RAZORPAY",
        status: PaymentStatus.PENDING,
        razorpayOrderId: orderId,
      });

      const webhookEvent = {
        id: "evt_unique_test_12345",
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_captured_12345",
              order_id: orderId,
              amount: 80000,
            },
          },
        },
      };

      // 1. First webhook delivery
      const res1 = await request(app)
        .post("/api/v1/payments/webhook")
        .set("x-razorpay-signature", "mock_webhook_signature")
        .send(webhookEvent);

      expect(res1.status).toBe(200);
      expect(res1.body.data.received).toBe(true);
      expect(res1.body.data.alreadyProcessed).toBeUndefined();

      // Check appointment and payment transitioned to BOOKED and COMPLETED
      const updatedAppt = await Appointment.findById(appt._id);
      expect(updatedAppt!.status).toBe(AppointmentStatus.BOOKED);
      const updatedPayment = await Payment.findOne({ razorpayOrderId: orderId });
      expect(updatedPayment!.status).toBe(PaymentStatus.COMPLETED);

      // 2. Replay attack: send the identical event again
      const res2 = await request(app)
        .post("/api/v1/payments/webhook")
        .set("x-razorpay-signature", "mock_webhook_signature")
        .send(webhookEvent);

      expect(res2.status).toBe(200);
      expect(res2.body.data.alreadyProcessed).toBe(true);

      // Check ProcessedWebhook only has 1 record
      const eventsCount = await ProcessedWebhook.countDocuments({
        eventId: webhookEvent.id,
      });
      expect(eventsCount).toBe(1);
    });
  });

  describe("Waitlist Engine", () => {
    it("allows patient to join waitlist and notifies when an appointment is cancelled", async () => {
      const { token, patientId } = await createPatientWithToken(701);
      const dateStr = "2026-10-25";

      // 1. Join waitlist
      const joinRes = await request(app)
        .post("/api/v1/waitlist")
        .set("Authorization", `Bearer ${token}`)
        .send({
          doctorId: testDoctor._id.toString(),
          date: dateStr,
        });

      expect(joinRes.status).toBe(201);
      expect(joinRes.body.data.waitlist.status).toBe("ACTIVE");

      // 2. Create another patient's appointment on that date
      const otherPatient = await createPatientWithToken(702);
      const apptDate = new Date(`${dateStr}T10:00:00.000Z`);
      const bookedAppt = await Appointment.create({
        patientId: otherPatient.patientId,
        doctorId: testDoctor._id,
        startAt: apptDate,
        endAt: new Date(apptDate.getTime() + 30 * 60 * 1000),
        status: AppointmentStatus.BOOKED,
        createdBy: otherPatient.userId,
      });

      // 3. Cancel the appointment
      await AppointmentService.cancelAppointment(
        bookedAppt._id.toString(),
        otherPatient.userId,
        "Cannot attend"
      );

      // 4. Verify waitlist entry is now NOTIFIED
      const updatedWaitlist = await Waitlist.findOne({
        doctorId: testDoctor._id,
        patientId,
        date: dateStr,
      });
      expect(updatedWaitlist!.status).toBe("NOTIFIED");
      expect(updatedWaitlist!.notifiedAt).not.toBeNull();
    });
  });
});

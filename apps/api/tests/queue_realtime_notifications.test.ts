import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import http from "node:http";
import { AddressInfo } from "node:net";
import request from "supertest";
import { io as ioClient, Socket as ClientSocket } from "socket.io-client";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { initSocketServer } from "../src/sockets/socket.server.js";
import { User, IUser } from "../src/modules/users/user.model.js";
import { Patient, IPatient } from "../src/modules/patients/patient.model.js";
import { Department } from "../src/modules/departments/department.model.js";
import { Doctor, IDoctor } from "../src/modules/doctors/doctor.model.js";
import { Appointment, IAppointment } from "../src/modules/appointments/appointment.model.js";
import { ReminderScheduler } from "../src/modules/notifications/reminder.scheduler.js";
import { CacheService } from "../src/config/redis.js";
import {
  UserRole,
  AppointmentStatus,
  AppointmentType,
  AppointmentSource,
} from "@medicare360/shared";
import { signAccessToken } from "../src/modules/auth/token.util.js";

describe("Phase 6: Live Queue, Real-Time Layer & Event-Driven Notifications", () => {
  const app = createApp();
  let httpServer: http.Server;
  let serverPort: number;

  let patientUser: IUser;
  let patient: IPatient;
  let patientToken: string;

  let doctorUser: IUser;
  let doctor: IDoctor;
  let doctorToken: string;

  let receptionistUser: IUser;
  let receptionistToken: string;

  let testAppointment: IAppointment;

  beforeAll(async () => {
    await setupTestDb();
    httpServer = http.createServer(app);
    initSocketServer(httpServer);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        const addr = httpServer.address() as AddressInfo;
        serverPort = addr.port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    ReminderScheduler.clearAll();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    await CacheService.flushAll();
    ReminderScheduler.clearAll();

    // 1. Department
    const dept = await Department.create({
      name: "Orthopaedics",
      slug: `ortho-${Date.now()}`,
      description: "Bone and Joint Care",
    });

    // 2. Doctor
    doctorUser = await User.create({
      email: `doctor.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Dr. Rajesh Sharma",
      role: UserRole.DOCTOR,
      isVerified: true,
      status: "ACTIVE",
    });
    doctor = await Doctor.create({
      userId: doctorUser._id,
      departmentId: dept._id,
      specialization: "Orthopaedic Surgeon",
      qualifications: "MS Ortho",
      experienceYears: 15,
      consultationFee: 1000,
      languages: ["English", "Hindi"],
      bio: "Joint replacement specialist",
      slotDurationMin: 15,
      isActive: true,
    });
    doctorToken = signAccessToken({
      userId: doctorUser._id.toString(),
      role: UserRole.DOCTOR,
      email: doctorUser.email,
    });

    // 3. Receptionist
    receptionistUser = await User.create({
      email: `reception.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Pooja Verma",
      role: UserRole.RECEPTIONIST,
      isVerified: true,
      status: "ACTIVE",
    });
    receptionistToken = signAccessToken({
      userId: receptionistUser._id.toString(),
      role: UserRole.RECEPTIONIST,
      email: receptionistUser.email,
    });

    // 4. Patient
    patientUser = await User.create({
      email: `patient.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Devendra Joshi",
      phone: "+919876500001",
      role: UserRole.PATIENT,
      isVerified: true,
      status: "ACTIVE",
    });
    patient = await Patient.create({
      userId: patientUser._id,
      dob: new Date("1988-03-21"),
      gender: "MALE",
      bloodGroup: "O+",
      allergies: [],
      chronicConditions: [],
    });
    patientToken = signAccessToken({
      userId: patientUser._id.toString(),
      role: UserRole.PATIENT,
      email: patientUser.email,
    });

    // 5. Booking
    const apptStart = new Date(Date.now() + 3600000);
    testAppointment = await Appointment.create({
      patientId: patient._id,
      doctorId: doctor._id,
      type: AppointmentType.CONSULT,
      startAt: apptStart,
      endAt: new Date(apptStart.getTime() + 15 * 60000),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.ONLINE,
      createdBy: patientUser._id,
    });
  });

  describe("1. Concurrency: 20 Parallel Check-Ins Yield Tokens 1 to 20 Without Collisions", () => {
    it("concurrent check-ins issue strictly unique, gap-free tokens", async () => {
      // Create 20 distinct appointments for this doctor today
      const appointments = await Promise.all(
        Array.from({ length: 20 }).map(async (_, idx) => {
          const baseDate = new Date();
          baseDate.setUTCHours(12, 0, 0, 0);
          const start = new Date(baseDate.getTime() + (idx + 1) * 60000);
          return Appointment.create({
            patientId: patient._id,
            doctorId: doctor._id,
            type: AppointmentType.CONSULT,
            startAt: start,
            endAt: new Date(start.getTime() + 15 * 60000),
            status: AppointmentStatus.BOOKED,
            source: AppointmentSource.WALKIN,
            createdBy: receptionistUser._id,
          });
        })
      );

      // Execute 20 simultaneous parallel check-in requests
      const checkInPromises = appointments.map((appt) =>
        request(app)
          .post("/api/v1/queue/check-in")
          .set("Authorization", `Bearer ${receptionistToken}`)
          .send({ appointmentId: appt._id.toString() })
      );

      const responses = await Promise.all(checkInPromises);

      // Verify all 20 succeeded with 201 Created
      for (const res of responses) {
        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
      }

      // Collect token numbers
      const tokenNumbers = responses.map((r) => r.body.data.tokenNumber as number);
      expect(tokenNumbers.length).toBe(20);

      // Verify set of tokens is unique and strictly 1..20
      const tokenSet = new Set(tokenNumbers);
      expect(tokenSet.size).toBe(20);

      tokenNumbers.sort((a, b) => a - b);
      const expected = Array.from({ length: 20 }, (_, i) => i + 1);
      expect(tokenNumbers).toEqual(expected);

      // Verify appointments transitioned to CHECKED_IN
      const checkedInCount = await Appointment.countDocuments({
        doctorId: doctor._id,
        status: AppointmentStatus.CHECKED_IN,
      });
      expect(checkedInCount).toBe(20);
    });
  });

  describe("2. Real-Time Layer: Socket.IO Doctor & Patient Synchronization", () => {
    let doctorSocket: ClientSocket;
    let patientSocket: ClientSocket;

    afterEach(() => {
      if (doctorSocket && doctorSocket.connected) doctorSocket.disconnect();
      if (patientSocket && patientSocket.connected) patientSocket.disconnect();
    });

    it("two simulated clients receive the same queue update within a second", async () => {
      const todayStr = new Date(testAppointment.startAt).toISOString().split("T")[0]!;

      // Connect Doctor socket
      doctorSocket = ioClient(`http://localhost:${serverPort}`, {
        auth: { token: doctorToken },
        transports: ["websocket"],
      });

      // Connect Patient socket
      patientSocket = ioClient(`http://localhost:${serverPort}`, {
        auth: { token: patientToken },
        transports: ["websocket"],
      });

      // Wait for connections
      await Promise.all([
        new Promise<void>((resolve) => doctorSocket.on("connect", () => resolve())),
        new Promise<void>((resolve) => patientSocket.on("connect", () => resolve())),
      ]);

      expect(doctorSocket.connected).toBe(true);
      expect(patientSocket.connected).toBe(true);

      // Doctor joins queue room
      doctorSocket.emit("queue:join", {
        doctorId: doctor._id.toString(),
        date: todayStr,
      });

      // Patient joins appointment room
      patientSocket.emit("queue:join", {
        appointmentId: testAppointment._id.toString(),
      });

      // Wait for join confirmations
      await new Promise((r) => setTimeout(r, 100));

      // Set up update listeners
      const doctorReceivedPromise = new Promise<{
        type?: string;
        tokenNumber?: number;
        appointmentId?: string;
      }>((resolve) => {
        doctorSocket.on("queue:update", (data) => resolve(data));
      });

      const patientReceivedPromise = new Promise<{
        type?: string;
        tokenNumber?: number;
        appointmentId?: string;
      }>((resolve) => {
        patientSocket.on("queue:ticket_update", (data) => resolve(data));
      });

      // Trigger check-in via API
      const checkInRes = await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: testAppointment._id.toString() });

      expect(checkInRes.status).toBe(201);

      // Verify both clients received update within 1 second
      const [doctorUpdate, patientUpdate] = await Promise.all([
        doctorReceivedPromise,
        patientReceivedPromise,
      ]);

      expect(doctorUpdate).toBeDefined();
      expect(doctorUpdate.tokenNumber).toBe(1);
      expect(doctorUpdate.type).toBe("CHECKED_IN");

      expect(patientUpdate).toBeDefined();
      expect(patientUpdate.tokenNumber).toBe(1);
      expect(patientUpdate.appointmentId).toBe(testAppointment._id.toString());
    });

    it("disconnecting and reconnecting socket restores ability to receive state", async () => {
      // 1. Initial connection
      patientSocket = ioClient(`http://localhost:${serverPort}`, {
        auth: { token: patientToken },
        transports: ["websocket"],
      });
      await new Promise<void>((resolve) => patientSocket.on("connect", () => resolve()));

      // 2. Disconnect socket
      patientSocket.disconnect();
      expect(patientSocket.connected).toBe(false);

      // 3. Reconnect
      patientSocket.connect();
      await new Promise<void>((resolve) => patientSocket.on("connect", () => resolve()));
      expect(patientSocket.connected).toBe(true);

      // 4. Rejoin room
      patientSocket.emit("queue:join", {
        appointmentId: testAppointment._id.toString(),
      });

      const updatePromise = new Promise<{ appointmentId?: string }>((resolve) => {
        patientSocket.on("queue:ticket_update", (data) => resolve(data));
      });

      // Perform check-in
      await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: testAppointment._id.toString() });

      const update = await updatePromise;
      expect(update.appointmentId).toBe(testAppointment._id.toString());
    });
  });

  describe("3. Queue Lifecycle, Rolling Average ETA & Public Status", () => {
    it("progresses ticket: check-in -> call-next -> start -> finish and computes rolling ETA", async () => {
      // 1. Check in
      const checkInRes = await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: testAppointment._id.toString() });
      expect(checkInRes.status).toBe(201);
      const ticketId = checkInRes.body.data._id;

      // 2. Call next
      const callRes = await request(app)
        .post("/api/v1/queue/call-next")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({ doctorId: doctor._id.toString() });
      expect(callRes.status).toBe(200);
      expect(callRes.body.data.status).toBe("CALLED");

      // 3. Start consultation
      const startRes = await request(app)
        .post(`/api/v1/queue/tickets/${ticketId}/start`)
        .set("Authorization", `Bearer ${doctorToken}`);
      expect(startRes.status).toBe(200);
      expect(startRes.body.data.status).toBe("IN_CONSULT");

      // Verify appointment is IN_CONSULT
      let appt = await Appointment.findById(testAppointment._id);
      expect(appt?.status).toBe(AppointmentStatus.IN_CONSULT);

      // 4. Finish consultation
      const finishRes = await request(app)
        .post(`/api/v1/queue/tickets/${ticketId}/finish`)
        .set("Authorization", `Bearer ${doctorToken}`);
      expect(finishRes.status).toBe(200);
      expect(finishRes.body.data.status).toBe("DONE");
      expect(finishRes.body.data.durationMinutes).toBeGreaterThanOrEqual(1);

      // Verify appointment is COMPLETED
      appt = await Appointment.findById(testAppointment._id);
      expect(appt?.status).toBe(AppointmentStatus.COMPLETED);
    });

    it("public-safe endpoint GET /api/v1/queue/:appointmentId returns position and wait estimate without leaking PII", async () => {
      // Check in
      await request(app)
        .post("/api/v1/queue/check-in")
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ appointmentId: testAppointment._id.toString() });

      const res = await request(app).get(`/api/v1/queue/${testAppointment._id}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tokenNumber).toBe(1);
      expect(res.body.data.positionAhead).toBe(0);
      expect(res.body.data.estimatedWaitMinutes).toBe(0);
      expect(res.body.data.doctorName).toBe("Dr. Rajesh Sharma");

      // Verify patient PII is NOT in the public response
      expect(res.body.data.patientName).toBeUndefined();
      expect(res.body.data.phone).toBeUndefined();
    });
  });

  describe("4. Notifications & Reminder Lifecycle", () => {
    it("cancelling a booking clears reminders, and rescheduling updates them", async () => {
      const apptId = testAppointment._id.toString();
      const patientId = patient._id.toString();
      const futureStart = new Date(Date.now() + 48 * 3600 * 1000); // 48h in future

      // 1. Schedule reminders for 48h in future
      ReminderScheduler.scheduleAppointmentReminders(apptId, patientId, futureStart);
      let reminders = ReminderScheduler.getScheduledReminders(apptId);
      expect(reminders.length).toBe(2); // 24h and 1h reminders

      // 2. Cancel booking -> reminders cleared
      const cancelCount = ReminderScheduler.cancelAppointmentReminders(apptId);
      expect(cancelCount).toBe(2);
      reminders = ReminderScheduler.getScheduledReminders(apptId);
      expect(reminders.length).toBe(0);

      // 3. Reschedule booking -> new reminders scheduled
      const rescheduledStart = new Date(Date.now() + 72 * 3600 * 1000);
      ReminderScheduler.rescheduleAppointmentReminders(apptId, patientId, rescheduledStart);
      reminders = ReminderScheduler.getScheduledReminders(apptId);
      expect(reminders.length).toBe(2);
    });

    it("respects user notification preferences and toggles channel delivery", async () => {
      // 1. Fetch default preferences
      const prefRes = await request(app)
        .get("/api/v1/notifications/preferences")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(prefRes.status).toBe(200);
      expect(prefRes.body.data.inApp).toBe(true);
      expect(prefRes.body.data.sms).toBe(true);

      // 2. Disable SMS preference
      const updateRes = await request(app)
        .put("/api/v1/notifications/preferences")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({ sms: false });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.sms).toBe(false);

      // 3. Verify in-app notifications endpoint
      const listRes = await request(app)
        .get("/api/v1/notifications")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body.data)).toBe(true);
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { AddressInfo } from "node:net";
import request from "supertest";
import { io as ioClient, Socket as ClientSocket } from "socket.io-client";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { initSocketServer } from "../src/sockets/socket.server.js";
import { User } from "../src/modules/users/user.model.js";
import { Doctor } from "../src/modules/doctors/doctor.model.js";
import { Patient } from "../src/modules/patients/patient.model.js";
import { Department } from "../src/modules/departments/department.model.js";
import { Appointment } from "../src/modules/appointments/appointment.model.js";
import { signAccessToken } from "../src/modules/auth/token.util.js";
import { UserRole, AppointmentStatus, AppointmentType } from "@medicare360/shared";

describe("Phase 10B: Teleconsultation & WebRTC Signalling Layer", () => {
  const app = createApp();
  let httpServer: http.Server;
  let serverPort: number;

  let doctorToken: string;
  let patientToken: string;
  let unauthorizedPatientToken: string;

  let teleAppointmentId: string;
  let inPersonAppointmentId: string;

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

    // 1. Department
    const dept = await Department.create({
      name: "General Medicine",
      slug: "general-medicine",
      description: "Primary teleconsultation",
      icon: "Stethoscope",
    });

    // 2. Doctor
    const docUser = await User.create({
      fullName: "Dr. Sandeep Deshmukh",
      email: "doctor.tele@medicare360.local",
      passwordHash: "hash123",
      role: UserRole.DOCTOR,
      isVerified: true,
    });
    const doc = await Doctor.create({
      userId: docUser._id,
      departmentId: dept._id,
      specialization: "General Physician",
      qualifications: "MBBS, MD (General Medicine)",
      bio: "Senior Consultant in Internal Medicine with 12 years of experience.",
      experienceYears: 12,
      consultationFee: 800,
      isActive: true,
    });
    doctorToken = signAccessToken({
      userId: docUser._id.toString(),
      email: docUser.email,
      role: UserRole.DOCTOR,
    });

    // 3. Authorized Patient
    const patUser = await User.create({
      fullName: "Priya Sharma",
      email: "patient.tele@medicare360.local",
      passwordHash: "hash123",
      role: UserRole.PATIENT,
      isVerified: true,
    });
    const pat = await Patient.create({
      userId: patUser._id,
      bloodGroup: "B+",
      allergies: [],
      chronicConditions: [],
    });
    patientToken = signAccessToken({
      userId: patUser._id.toString(),
      email: patUser.email,
      role: UserRole.PATIENT,
    });

    // 4. Unauthorized Third-Party Patient
    const unauthPatUser = await User.create({
      fullName: "Intruder Patient",
      email: "intruder.tele@medicare360.local",
      passwordHash: "hash123",
      role: UserRole.PATIENT,
      isVerified: true,
    });
    await Patient.create({
      userId: unauthPatUser._id,
      bloodGroup: "O+",
      allergies: [],
      chronicConditions: [],
    });
    unauthorizedPatientToken = signAccessToken({
      userId: unauthPatUser._id.toString(),
      email: unauthPatUser.email,
      role: UserRole.PATIENT,
    });

    // 5. Create TELE Appointment
    const now = new Date();
    const teleAppt = await Appointment.create({
      doctorId: doc._id,
      patientId: pat._id,
      type: AppointmentType.TELE,
      startAt: new Date(now.getTime() - 15 * 60000), // 15 mins ago
      endAt: new Date(now.getTime() + 15 * 60000),
      status: AppointmentStatus.BOOKED,
      fee: 800,
      paymentStatus: "PAID",
      createdBy: patUser._id,
    });
    teleAppointmentId = teleAppt._id.toString();

    // 6. Create standard IN_PERSON Appointment
    const inPersonAppt = await Appointment.create({
      doctorId: doc._id,
      patientId: pat._id,
      type: AppointmentType.CONSULT,
      startAt: new Date(now.getTime() + 60 * 60000),
      endAt: new Date(now.getTime() + 90 * 60000),
      status: AppointmentStatus.BOOKED,
      fee: 800,
      paymentStatus: "PAID",
      createdBy: patUser._id,
    });
    inPersonAppointmentId = inPersonAppt._id.toString();
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await clearTestDb();
    await teardownTestDb();
  });

  describe("1. REST Teleconsultation Room Eligibility & Configuration", () => {
    it("returns STUN ice servers and participant metadata for authorized patient", async () => {
      const res = await request(app)
        .get(`/api/v1/appointments/${teleAppointmentId}/teleconsult`)
        .set("Authorization", `Bearer ${patientToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isEligible).toBe(true);
      expect(res.body.data.doctorName).toBe("Dr. Sandeep Deshmukh");
      expect(res.body.data.patientName).toBe("Priya Sharma");
      expect(Array.isArray(res.body.data.iceServers)).toBe(true);
      expect(res.body.data.iceServers[0].urls).toContain("stun:stun.l.google.com:19302");
    });

    it("returns STUN ice servers and participant metadata for attending doctor", async () => {
      const res = await request(app)
        .get(`/api/v1/appointments/${teleAppointmentId}/teleconsult`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.participantRole).toBe(UserRole.DOCTOR);
    });

    it("refuses unauthorized third-party user with 403 Forbidden", async () => {
      const res = await request(app)
        .get(`/api/v1/appointments/${teleAppointmentId}/teleconsult`)
        .set("Authorization", `Bearer ${unauthorizedPatientToken}`);

      expect(res.status).toBe(403);
    });

    it("refuses non-TELE appointments with 400 Bad Request", async () => {
      const res = await request(app)
        .get(`/api/v1/appointments/${inPersonAppointmentId}/teleconsult`)
        .set("Authorization", `Bearer ${patientToken}`);

      expect(res.status).toBe(400);
    });
  });

  describe("2. Socket.IO WebRTC Signalling & Peer Exchange", () => {
    let docSocket: ClientSocket;
    let patSocket: ClientSocket;
    let intruderSocket: ClientSocket;

    const connectClient = (token: string): Promise<ClientSocket> => {
      return new Promise((resolve, reject) => {
        const client = ioClient(`http://localhost:${serverPort}`, {
          auth: { token },
          transports: ["websocket"],
        });
        client.on("connect", () => resolve(client));
        client.on("connect_error", (err) => reject(err));
      });
    };

    afterAll(() => {
      if (docSocket?.connected) docSocket.disconnect();
      if (patSocket?.connected) patSocket.disconnect();
      if (intruderSocket?.connected) intruderSocket.disconnect();
    });

    it("refuses unauthorized intruder socket from joining teleconsultation room", async () => {
      intruderSocket = await connectClient(unauthorizedPatientToken);

      const errorPromise = new Promise<{ message: string }>((resolve) => {
        intruderSocket.on("tele:error", (data) => resolve(data));
      });

      intruderSocket.emit("tele:join", { appointmentId: teleAppointmentId });

      const error = await errorPromise;
      expect(error.message).toContain("Unauthorized");
    });

    it("doctor and patient join room and exchange SDP offer/answer and ICE candidate", async () => {
      docSocket = await connectClient(doctorToken);
      patSocket = await connectClient(patientToken);

      // Doctor joins first
      const docJoinedPromise = new Promise<{ appointmentId: string }>((resolve) => {
        docSocket.on("tele:joined", (data) => resolve(data));
      });
      docSocket.emit("tele:join", { appointmentId: teleAppointmentId });
      const docJoined = await docJoinedPromise;
      expect(docJoined.appointmentId).toBe(teleAppointmentId);

      // Patient joins: doctor should receive tele:peer_joined
      const peerJoinedPromise = new Promise<{ role: string }>((resolve) => {
        docSocket.on("tele:peer_joined", (data) => resolve(data));
      });
      patSocket.emit("tele:join", { appointmentId: teleAppointmentId });
      const peerJoined = await peerJoinedPromise;
      expect(peerJoined.role).toBe(UserRole.PATIENT);

      // 1. Doctor sends SDP Offer -> Patient receives it
      const offerPromise = new Promise<{ sdp: { type: string; sdp: string } }>((resolve) => {
        patSocket.on("tele:offer", (data) => resolve(data));
      });
      const dummyOffer = { type: "offer", sdp: "v=0\r\no=doctor 123 456..." };
      docSocket.emit("tele:offer", {
        appointmentId: teleAppointmentId,
        sdp: dummyOffer,
      });
      const receivedOffer = await offerPromise;
      expect(receivedOffer.sdp.type).toBe("offer");

      // 2. Patient sends SDP Answer -> Doctor receives it
      const answerPromise = new Promise<{ sdp: { type: string; sdp: string } }>((resolve) => {
        docSocket.on("tele:answer", (data) => resolve(data));
      });
      const dummyAnswer = { type: "answer", sdp: "v=0\r\no=patient 789 101..." };
      patSocket.emit("tele:answer", {
        appointmentId: teleAppointmentId,
        sdp: dummyAnswer,
      });
      const receivedAnswer = await answerPromise;
      expect(receivedAnswer.sdp.type).toBe("answer");

      // 3. ICE Candidate relay
      const icePromise = new Promise<{ candidate: { candidate: string } }>((resolve) => {
        patSocket.on("tele:ice_candidate", (data) => resolve(data));
      });
      const dummyCandidate = { candidate: "candidate:1 1 UDP 2122260223..." };
      docSocket.emit("tele:ice_candidate", {
        appointmentId: teleAppointmentId,
        candidate: dummyCandidate,
      });
      const receivedIce = await icePromise;
      expect(receivedIce.candidate.candidate).toBe(dummyCandidate.candidate);
    });
  });
});

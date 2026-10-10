import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User } from "../src/modules/users/user.model.js";
import { Patient } from "../src/modules/patients/patient.model.js";
import { AuditLog } from "../src/modules/audit/audit.model.js";
import { Session } from "../src/modules/auth/session.model.js";
import { UserRole } from "@medicare360/shared";

describe("Phase 1: Authentication & RBAC Integration Tests", () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  const validPatient = {
    email: "patient@example.com",
    password: "Password@123",
    fullName: "Rohan Sharma",
    phone: "+919876543210",
    dob: "1995-05-15",
    gender: "MALE" as const,
    bloodGroup: "O+" as const,
  };

  it("registers a patient, creates Patient profile, and never returns password hash", async () => {
    const res = await request(app).post("/api/v1/auth/register").send(validPatient);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(validPatient.email);
    expect(res.body.data.user.role).toBe(UserRole.PATIENT);
    expect(res.body.data.accessToken).toBeDefined();

    // Security check: password hash must NEVER be returned
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");

    // Cookie check: refresh token set in httpOnly cookie
    const cookies = res.headers["set-cookie"] as unknown as string[];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toContain("refreshToken=");
    expect(cookies[0]).toContain("HttpOnly");

    // Database check: User and Patient document created
    const userInDb = await User.findOne({ email: validPatient.email });
    expect(userInDb).not.toBeNull();

    const patientInDb = await Patient.findOne({ userId: userInDb!._id });
    expect(patientInDb).not.toBeNull();
    expect(patientInDb!.bloodGroup).toBe("O+");
  });

  it("rejects duplicate email with HTTP 409", async () => {
    await request(app).post("/api/v1/auth/register").send(validPatient);
    const res = await request(app).post("/api/v1/auth/register").send(validPatient);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("handles login failures with generic error message and writes audit log", async () => {
    await request(app).post("/api/v1/auth/register").send(validPatient);

    // Wrong password
    const resWrongPass = await request(app).post("/api/v1/auth/login").send({
      email: validPatient.email,
      password: "WrongPassword@123",
    });

    expect(resWrongPass.status).toBe(401);
    expect(resWrongPass.body.success).toBe(false);
    expect(resWrongPass.body.error.message).toBe("Invalid email or password");

    // Check failed audit log
    const failedLog = await AuditLog.findOne({ action: "AUTH_LOGIN_FAILED" });
    expect(failedLog).not.toBeNull();
    expect(failedLog!.actorEmail).toBe(validPatient.email);

    // Login success
    const resSuccess = await request(app).post("/api/v1/auth/login").send({
      email: validPatient.email,
      password: validPatient.password,
    });

    expect(resSuccess.status).toBe(200);
    expect(resSuccess.body.success).toBe(true);
    expect(resSuccess.body.data.accessToken).toBeDefined();

    // Check success audit log
    const successLog = await AuditLog.findOne({ action: "AUTH_LOGIN_SUCCESS" });
    expect(successLog).not.toBeNull();
  });

  it("rotates refresh token on valid refresh request", async () => {
    const regRes = await request(app).post("/api/v1/auth/register").send(validPatient);
    const cookies = regRes.headers["set-cookie"] as unknown as string[];
    const initialCookie = cookies[0]!;

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [initialCookie]);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.success).toBe(true);
    expect(refreshRes.body.data.accessToken).toBeDefined();

    const newCookies = refreshRes.headers["set-cookie"] as unknown as string[];
    expect(newCookies[0]).toBeDefined();
    expect(newCookies[0]).not.toBe(initialCookie); // Rotated to new token
  });

  it("REUSE DETECTION: replaying an old refresh token revokes all sessions in the family", async () => {
    // 1. Register user
    const regRes = await request(app).post("/api/v1/auth/register").send(validPatient);
    const initialCookie = (regRes.headers["set-cookie"] as unknown as string[])[0]!;

    // 2. Perform legitimate rotation
    const rotateRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [initialCookie]);
    expect(rotateRes.status).toBe(200);
    const rotatedCookie = (rotateRes.headers["set-cookie"] as unknown as string[])[0]!;

    // 3. Attacker replays initialCookie (which has already been rotated/revoked)
    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [initialCookie]);

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.message).toContain("Session compromised");

    // 4. Verification: The legitimate rotated session must NOW also be revoked!
    const subsequentRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [rotatedCookie]);

    expect(subsequentRes.status).toBe(401);

    // 5. Verification: All sessions in the family are marked revoked in database
    const allSessions = await Session.find();
    expect(allSessions.length).toBeGreaterThan(0);
    for (const session of allSessions) {
      expect(session.revokedAt).not.toBeNull();
    }

    // 6. Verification: Audit log recorded reuse detection
    const reuseAudit = await AuditLog.findOne({ action: "AUTH_REFRESH_REUSE_DETECTED" });
    expect(reuseAudit).not.toBeNull();
  });

  it("enforces RBAC: returns 403 Forbidden when a patient attempts to access admin endpoint", async () => {
    const regRes = await request(app).post("/api/v1/auth/register").send(validPatient);
    const patientToken = regRes.body.data.accessToken;

    const res = await request(app)
      .post("/api/v1/admin/users/staff")
      .set("Authorization", `Bearer ${patientToken}`)
      .send({
        email: "doctor@example.com",
        fullName: "Dr. Ananya Roy",
        role: "DOCTOR",
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("allows Admin to create staff and generates temporary password with mustChangePassword flag", async () => {
    // Create admin user with valid password hash
    const bcrypt = await import("bcryptjs");
    const salt = await bcrypt.default.genSalt(10);
    const passwordHash = await bcrypt.default.hash("Admin@Secret123", salt);

    await User.create({
      email: "admin@example.com",
      passwordHash,
      fullName: "Super Admin",
      role: UserRole.ADMIN,
      isVerified: true,
      status: "ACTIVE",
    });

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: "admin@example.com",
      password: "Admin@Secret123",
    });

    expect(loginRes.status).toBe(200);
    const adminToken = loginRes.body.data.accessToken;

    const staffRes = await request(app)
      .post("/api/v1/admin/users/staff")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        email: "doctor@example.com",
        fullName: "Dr. Ananya Roy",
        role: "DOCTOR",
        phone: "+919876543299",
      });

    expect(staffRes.status).toBe(201);
    expect(staffRes.body.success).toBe(true);
    expect(staffRes.body.data.temporaryPassword).toBeDefined();

    const createdDoctor = await User.findOne({ email: "doctor@example.com" });
    expect(createdDoctor).not.toBeNull();
    expect(createdDoctor!.role).toBe(UserRole.DOCTOR);
    expect(createdDoctor!.mustChangePassword).toBe(true);
  });

  it("returns 401 for expired or invalid access token on /me", async () => {
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", "Bearer invalid.token.value");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });
});

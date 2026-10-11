import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";
import { User, IUser } from "../src/modules/users/user.model.js";
import { Patient, IPatient } from "../src/modules/patients/patient.model.js";
import { Department } from "../src/modules/departments/department.model.js";
import { Doctor, IDoctor } from "../src/modules/doctors/doctor.model.js";
import { Appointment, IAppointment } from "../src/modules/appointments/appointment.model.js";
import { Medicine, Interaction } from "../src/modules/clinical/medicine.model.js";
import { MedicalRecord } from "../src/modules/clinical/record.model.js";
import { Consent } from "../src/modules/clinical/consent.model.js";
import { AuditLog } from "../src/modules/audit/audit.model.js";
import { CacheService } from "../src/config/redis.js";
import {
  UserRole,
  AppointmentStatus,
  AppointmentType,
  AppointmentSource,
} from "@medicare360/shared";
import { signAccessToken } from "../src/modules/auth/token.util.js";

interface WarningResponse {
  type: string;
  severity?: string;
  message: string;
}

describe("Phase 5: Clinical Module (Encounters, Safety Engine, Prescriptions, Records & Consent)", () => {
  const app = createApp();

  let patientUser: IUser;
  let patient: IPatient;
  let patientToken: string;

  let doctor1User: IUser;
  let doctor1: IDoctor;
  let doctor1Token: string;

  let doctor2User: IUser;
  let doctor2: IDoctor;
  let doctor2Token: string;

  let _adminUser: IUser;

  let testAppointment: IAppointment;

  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    await CacheService.flushAll();

    // 1. Department
    const dept = await Department.create({
      name: "General Medicine",
      slug: `gen-med-${Date.now()}`,
      description: "Internal Medicine and Primary Care",
    });

    // 2. Patient with Penicillin Allergy
    patientUser = await User.create({
      email: `patient.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Aarav Sharma",
      phone: "+919876543210",
      role: UserRole.PATIENT,
      isVerified: true,
      status: "ACTIVE",
    });
    patient = await Patient.create({
      userId: patientUser._id,
      dob: new Date("1995-05-15"),
      gender: "MALE",
      bloodGroup: "B+",
      allergies: ["penicillin", "aspirin"],
      chronicConditions: ["Hypertension"],
    });
    patientToken = signAccessToken({
      userId: patientUser._id.toString(),
      role: UserRole.PATIENT,
      email: patientUser.email,
    });

    // 3. Doctor 1 (Treating Doctor)
    doctor1User = await User.create({
      email: `doc1.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Dr. Ananya Roy",
      role: UserRole.DOCTOR,
      isVerified: true,
      status: "ACTIVE",
    });
    doctor1 = await Doctor.create({
      userId: doctor1User._id,
      departmentId: dept._id,
      specialization: "General Physician",
      qualifications: "MBBS, MD",
      experienceYears: 10,
      consultationFee: 800,
      languages: ["English", "Hindi"],
      bio: "Primary care physician",
      slotDurationMin: 15,
      isActive: true,
    });
    doctor1Token = signAccessToken({
      userId: doctor1User._id.toString(),
      role: UserRole.DOCTOR,
      email: doctor1User.email,
    });

    // 4. Doctor 2 (Unrelated Doctor with no prior appointment)
    doctor2User = await User.create({
      email: `doc2.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Dr. Vikram Patel",
      role: UserRole.DOCTOR,
      isVerified: true,
      status: "ACTIVE",
    });
    doctor2 = await Doctor.create({
      userId: doctor2User._id,
      departmentId: dept._id,
      specialization: "Neurology",
      qualifications: "MBBS, DM",
      experienceYears: 14,
      consultationFee: 1500,
      languages: ["English", "Gujarati"],
      bio: "Consultant Neurologist",
      slotDurationMin: 20,
      isActive: true,
    });
    doctor2Token = signAccessToken({
      userId: doctor2User._id.toString(),
      role: UserRole.DOCTOR,
      email: doctor2User.email,
    });

    // 5. Admin
    _adminUser = await User.create({
      email: `admin.${Date.now()}@medicare360.com`,
      passwordHash: "hash",
      fullName: "Hospital Admin",
      role: UserRole.ADMIN,
      isVerified: true,
      status: "ACTIVE",
    });

    // 6. Appointment between Patient and Doctor 1
    const apptStart = new Date(Date.now() + 3600000);
    testAppointment = await Appointment.create({
      patientId: patient._id,
      doctorId: doctor1._id,
      type: AppointmentType.CONSULT,
      startAt: apptStart,
      endAt: new Date(apptStart.getTime() + 15 * 60000),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.ONLINE,
      createdBy: patientUser._id,
    });

    // 7. Seed sample medicines & interactions
    await Medicine.create([
      {
        name: "Amoxicillin 500mg",
        genericName: "Amoxicillin",
        drugClass: "Penicillins",
        form: "CAPSULE",
        strength: "500mg",
      },
      {
        name: "Paracetamol 650mg",
        genericName: "Paracetamol",
        drugClass: "Analgesic-Antipyretic",
        form: "TABLET",
        strength: "650mg",
      },
      {
        name: "Ibuprofen 400mg",
        genericName: "Ibuprofen",
        drugClass: "NSAID",
        form: "TABLET",
        strength: "400mg",
      },
      {
        name: "Naproxen 500mg",
        genericName: "Naproxen",
        drugClass: "NSAID",
        form: "TABLET",
        strength: "500mg",
      },
      {
        name: "Metoprolol 50mg",
        genericName: "Metoprolol",
        drugClass: "Beta-Blockers",
        form: "TABLET",
        strength: "50mg",
      },
      {
        name: "Diltiazem 60mg",
        genericName: "Diltiazem",
        drugClass: "Calcium Channel Blockers",
        form: "TABLET",
        strength: "60mg",
      },
    ]);

    await Interaction.create({
      drugClassA: "Beta-Blockers",
      drugClassB: "Calcium Channel Blockers",
      severity: "MAJOR",
      note: "Co-administration increases risk of severe bradycardia and AV heart block.",
    });
  });

  describe("1. Consultation Encounter Lifecycle", () => {
    it("doctor starts encounter, moves appointment to IN_CONSULT, saves vitals and diagnosis", async () => {
      // 1. Start encounter
      const startRes = await request(app)
        .post("/api/v1/clinical/encounters/start")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({ appointmentId: testAppointment._id.toString() });

      expect(startRes.status).toBe(201);
      expect(startRes.body.success).toBe(true);
      expect(startRes.body.data.status).toBe("DRAFT");
      expect(startRes.body.data.doctorId).toBe(doctor1._id.toString());

      const encounterId = startRes.body.data._id;

      // Verify appointment transitioned to IN_CONSULT
      const updatedAppt = await Appointment.findById(testAppointment._id);
      expect(updatedAppt?.status).toBe(AppointmentStatus.IN_CONSULT);

      // 2. Save vitals and diagnoses
      const saveRes = await request(app)
        .put(`/api/v1/clinical/encounters/${encounterId}`)
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({
          vitals: {
            bp: "120/80",
            pulse: 72,
            temp: 98.6,
            spo2: 99,
            weight: 68.5,
          },
          complaints: "Mild fever and sore throat for 2 days",
          diagnosis: ["Acute Upper Respiratory Tract Infection", "Pharyngitis"],
          notes: "Patient well hydrated. Throat slightly erythematous.",
          followUpDate: new Date(Date.now() + 7 * 86400000).toISOString(),
          status: "COMPLETED",
        });

      expect(saveRes.status).toBe(200);
      expect(saveRes.body.data.status).toBe("COMPLETED");
      expect(saveRes.body.data.vitals.bp).toBe("120/80");
      expect(saveRes.body.data.diagnosis.length).toBe(2);

      // Verify appointment transitioned to COMPLETED
      const completedAppt = await Appointment.findById(testAppointment._id);
      expect(completedAppt?.status).toBe(AppointmentStatus.COMPLETED);
    });

    it("rejects starting consultation if doctor does not own the appointment", async () => {
      const res = await request(app)
        .post("/api/v1/clinical/encounters/start")
        .set("Authorization", `Bearer ${doctor2Token}`)
        .send({ appointmentId: testAppointment._id.toString() });

      expect(res.status).toBe(403);
    });
  });

  describe("2. Clinical Safety Engine (Allergy, Duplicate Class, Drug Interaction)", () => {
    let encounterId: string;

    beforeEach(async () => {
      const startRes = await request(app)
        .post("/api/v1/clinical/encounters/start")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({ appointmentId: testAppointment._id.toString() });
      encounterId = startRes.body.data._id;
    });

    it("detects penicillin allergy when Amoxicillin is prescribed and blocks without override", async () => {
      const res = await request(app)
        .post("/api/v1/clinical/prescriptions")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({
          encounterId,
          items: [
            {
              name: "Amoxicillin 500mg",
              genericName: "Amoxicillin",
              drugClass: "Penicillins",
              dose: "500mg",
              frequency: "1-0-1",
              durationDays: 5,
              instructions: "Take after meals",
            },
          ],
          overrideAcknowledged: false,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("SAFETY_WARNINGS_DETECTED");

      const warnings = res.body.error.details.warnings as WarningResponse[];
      expect(warnings.length).toBeGreaterThan(0);
      const allergyWarning = warnings.find((w: WarningResponse) => w.type === "ALLERGY");
      expect(allergyWarning).toBeDefined();
      expect(allergyWarning?.severity).toBe("CONTRAINDICATED");
      expect(allergyWarning?.message).toContain("penicillin");
    });

    it("detects duplicate drug class when multiple NSAIDs are prescribed", async () => {
      const res = await request(app)
        .post("/api/v1/clinical/prescriptions")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({
          encounterId,
          items: [
            {
              name: "Ibuprofen 400mg",
              drugClass: "NSAID",
              dose: "400mg",
              frequency: "1-0-1",
              durationDays: 3,
            },
            {
              name: "Naproxen 500mg",
              drugClass: "NSAID",
              dose: "500mg",
              frequency: "1-0-0",
              durationDays: 3,
            },
          ],
          overrideAcknowledged: false,
        });

      expect(res.status).toBe(400);
      const warnings = res.body.error.details.warnings as WarningResponse[];
      const dupWarning = warnings.find((w: WarningResponse) => w.type === "DUPLICATE_CLASS");
      expect(dupWarning).toBeDefined();
      expect(dupWarning?.severity).toBe("MAJOR");
      expect(dupWarning?.message).toContain("NSAID");
    });

    it("detects drug-drug interaction between Beta-Blockers and Calcium Channel Blockers", async () => {
      const res = await request(app)
        .post("/api/v1/clinical/prescriptions")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({
          encounterId,
          items: [
            {
              name: "Metoprolol 50mg",
              drugClass: "Beta-Blockers",
              dose: "50mg",
              frequency: "1-0-0",
              durationDays: 14,
            },
            {
              name: "Diltiazem 60mg",
              drugClass: "Calcium Channel Blockers",
              dose: "60mg",
              frequency: "1-0-1",
              durationDays: 14,
            },
          ],
          overrideAcknowledged: false,
        });

      expect(res.status).toBe(400);
      const warnings = res.body.error.details.warnings as WarningResponse[];
      const interWarning = warnings.find((w: WarningResponse) => w.type === "INTERACTION");
      expect(interWarning).toBeDefined();
      expect(interWarning?.severity).toBe("MAJOR");
      expect(interWarning?.message).toContain("bradycardia");
    });

    it("allows doctor to override safety warnings with explicit acknowledgement and audits the override", async () => {
      const res = await request(app)
        .post("/api/v1/clinical/prescriptions")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({
          encounterId,
          items: [
            {
              name: "Amoxicillin 500mg",
              genericName: "Amoxicillin",
              drugClass: "Penicillins",
              dose: "500mg",
              frequency: "1-0-1",
              durationDays: 5,
            },
          ],
          overrideAcknowledged: true,
          overrideReason: "Desensitization therapy completed under allergist supervision",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.overrideAcknowledged).toBe(true);
      expect(res.body.data.verificationHash).toBeDefined();

      // Check Audit Log for override
      const auditEntry = await AuditLog.findOne({
        action: "PRESCRIPTION_OVERRIDE",
        actorId: doctor1User._id.toString(),
      });
      expect(auditEntry).toBeDefined();
      const diff = auditEntry?.diff as Record<string, unknown> | undefined;
      expect(String(diff?.overrideReason)).toContain("Desensitization therapy");
    });
  });

  describe("3. Prescription PDF & Public QR Hash Verification", () => {
    let prescriptionId: string;
    let verificationHash: string;

    beforeEach(async () => {
      const startRes = await request(app)
        .post("/api/v1/clinical/encounters/start")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({ appointmentId: testAppointment._id.toString() });

      const rxRes = await request(app)
        .post("/api/v1/clinical/prescriptions")
        .set("Authorization", `Bearer ${doctor1Token}`)
        .send({
          encounterId: startRes.body.data._id,
          items: [
            {
              name: "Paracetamol 650mg",
              genericName: "Paracetamol",
              drugClass: "Analgesic-Antipyretic",
              dose: "650mg",
              frequency: "1-0-1",
              durationDays: 3,
              instructions: "Take after meals for fever",
            },
          ],
          overrideAcknowledged: false,
        });

      prescriptionId = rxRes.body.data._id;
      verificationHash = rxRes.body.data.verificationHash;
    });

    it("downloads in-memory streaming PDF with %PDF- header and hospital metadata", async () => {
      const res = await request(app)
        .get(`/api/v1/clinical/prescriptions/${prescriptionId}/pdf`)
        .set("Authorization", `Bearer ${patientToken}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      const buffer = res.body as Buffer;
      expect(buffer.toString("utf-8", 0, 5)).toBe("%PDF-");
    });

    it("public QR verification endpoint validates genuine hash without exposing patient PII", async () => {
      const res = await request(app).get(`/api/v1/verify/prescription/${verificationHash}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.valid).toBe(true);
      expect(res.body.data.doctorName).toBe("Dr. Ananya Roy");
      expect(res.body.data.status).toBe("VALID");

      // Verify zero patient PII leaked in public payload
      expect(res.body.data.patientName).toBeUndefined();
      expect(res.body.data.allergies).toBeUndefined();
      expect(res.body.data.medications).toBeUndefined();
    });

    it("public QR verification endpoint returns valid: false for tampered hash", async () => {
      const res = await request(app).get("/api/v1/verify/prescription/tampered-hash-00000000");

      expect(res.status).toBe(200);
      expect(res.body.data.valid).toBe(false);
    });
  });

  describe("4. Consent-Gated Access & Patient Medical Timeline", () => {
    beforeEach(async () => {
      // Create a medical record for patient
      await MedicalRecord.create({
        patientId: patient._id,
        type: "REPORT",
        title: "Complete Blood Count (CBC)",
        description: "Routine health screening",
        fileUrl: "https://storage.medicare360.com/records/cbc-101.pdf",
        uploadedBy: {
          userId: patientUser._id,
          role: UserRole.PATIENT,
        },
      });
    });

    it("patient can access their own timeline", async () => {
      const res = await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${patientToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.timeline.length).toBeGreaterThanOrEqual(1);
    });

    it("doctor with existing appointment relationship can access timeline", async () => {
      // Doctor 1 has an appointment with this patient
      const res = await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${doctor1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.patient.bloodGroup).toBe("B+");
    });

    it("doctor WITHOUT appointment or consent gets 403 Forbidden", async () => {
      // Doctor 2 has NO appointment and NO consent
      const res = await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${doctor2Token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("doctor WITHOUT appointment gets access after patient grants consent", async () => {
      // 1. Patient grants consent to Doctor 2 for 48 hours
      const consentRes = await request(app)
        .post("/api/v1/clinical/consents")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({
          grantedToDoctorId: doctor2._id.toString(),
          expiresInHours: 48,
        });

      expect(consentRes.status).toBe(201);
      expect(consentRes.body.data.accessCode).toBeDefined();

      // 2. Doctor 2 can now access timeline
      const timelineRes = await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${doctor2Token}`);

      expect(timelineRes.status).toBe(200);
      expect(timelineRes.body.data.timeline.length).toBeGreaterThanOrEqual(1);
    });

    it("rejects access once consent is revoked by the patient", async () => {
      // 1. Grant consent
      const consentRes = await request(app)
        .post("/api/v1/clinical/consents")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({
          grantedToDoctorId: doctor2._id.toString(),
          expiresInHours: 24,
        });

      const consentId = consentRes.body.data._id;

      // 2. Revoke consent
      const revokeRes = await request(app)
        .post(`/api/v1/clinical/consents/${consentId}/revoke`)
        .set("Authorization", `Bearer ${patientToken}`);

      expect(revokeRes.status).toBe(200);
      expect(revokeRes.body.data.revokedAt).toBeDefined();

      // 3. Doctor 2 is now rejected
      const timelineRes = await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${doctor2Token}`);

      expect(timelineRes.status).toBe(403);
    });

    it("rejects access when consent has expired", async () => {
      // Create manually expired consent
      await Consent.create({
        patientId: patient._id,
        grantedToDoctorId: doctor2._id,
        expiresAt: new Date(Date.now() - 3600000), // 1 hour ago
        revokedAt: null,
      });

      const timelineRes = await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${doctor2Token}`);

      expect(timelineRes.status).toBe(403);
    });

    it("verifies mandatory audit trail is written on patient timeline read", async () => {
      await request(app)
        .get(`/api/v1/clinical/patients/${patient._id}/timeline`)
        .set("Authorization", `Bearer ${patientToken}`);

      const audit = await AuditLog.findOne({
        action: "PATIENT_TIMELINE_VIEWED",
        resourceType: "Patient",
        resourceId: patient._id.toString(),
      });

      expect(audit).toBeDefined();
      expect(audit?.actorId).toBe(patientUser._id.toString());
      expect(audit?.role).toBe(UserRole.PATIENT);
    });
  });
});

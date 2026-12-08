import mongoose from "mongoose";
import { MedicalRecord, IMedicalRecord } from "./record.model.js";
import { Encounter } from "./encounter.model.js";
import { Prescription } from "./prescription.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { Patient, IPatient } from "../patients/patient.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { ConsentService } from "./consent.service.js";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";
import { CreateRecordInput } from "@medicare360/shared";

export interface TimelineItem {
  id: string;
  type: "APPOINTMENT" | "ENCOUNTER" | "PRESCRIPTION" | "RECORD";
  timestamp: Date;
  summary: string;
  data: unknown;
}

export class RecordService {
  static async createRecord(
    requestingUser: { id: string; role: string },
    input: CreateRecordInput,
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<IMedicalRecord> {
    const patient = await Patient.findById(input.patientId);
    if (!patient) {
      throw AppError.notFound("Patient not found");
    }

    if (requestingUser.role === "PATIENT") {
      if (patient.userId.toString() !== requestingUser.id) {
        throw AppError.forbidden("You can only upload records for your own profile");
      }
    } else if (requestingUser.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ userId: requestingUser.id });
      if (!doctor) {
        throw AppError.forbidden("Doctor profile not found");
      }
      const accessResult = await ConsentService.checkDoctorAccess(doctor._id, patient._id);
      if (!accessResult.hasAccess) {
        throw AppError.forbidden(
          "Access denied. You do not have an active appointment or valid consent grant for this patient."
        );
      }
    } else if (requestingUser.role !== "ADMIN") {
      throw AppError.forbidden("You are not authorized to upload records for this patient");
    }

    const record = await MedicalRecord.create({
      patientId: patient._id,
      type: input.type,
      title: input.title,
      description: input.description,
      fileUrl: input.fileUrl,
      fileType: input.fileType || "application/pdf",
      fileSize: input.fileSize || 0,
      uploadedBy: {
        userId: new mongoose.Types.ObjectId(requestingUser.id),
        role: requestingUser.role,
      },
      tags: input.tags || [],
    });

    await AuditService.log({
      actorId: requestingUser.id,
      role: requestingUser.role,
      action: "MEDICAL_RECORD_UPLOADED",
      resourceType: "MedicalRecord",
      resourceId: record._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
      diff: { title: record.title, type: record.type, fileUrl: record.fileUrl },
    });

    return record;
  }

  static async getPatientTimeline(
    patientId: string,
    requestingUser: { id: string; role: string },
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<{
    patient: {
      id: string;
      gender?: string;
      bloodGroup?: string;
      allergies: string[];
      chronicConditions: string[];
    };
    timeline: TimelineItem[];
  }> {
    let patient: IPatient | null = null;
    if (patientId === "me") {
      patient = await Patient.findOne({ userId: requestingUser.id });
    } else if (mongoose.Types.ObjectId.isValid(patientId)) {
      patient = await Patient.findById(patientId);
    }
    if (!patient) {
      throw AppError.notFound("Patient not found");
    }

    // Access control & active consent record scoping
    let activeConsentRecordIds: mongoose.Types.ObjectId[] | null = null;
    if (requestingUser.role === "PATIENT") {
      if (patient.userId.toString() !== requestingUser.id) {
        throw AppError.forbidden("You cannot access another patient's medical timeline");
      }
    } else if (requestingUser.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ userId: requestingUser.id });
      if (!doctor) {
        throw AppError.forbidden("Doctor profile not found");
      }
      const accessResult = await ConsentService.checkDoctorAccess(doctor._id, patient._id);
      if (!accessResult.hasAccess) {
        throw AppError.forbidden(
          "Access denied. You do not have an active appointment or valid consent grant for this patient."
        );
      }
      if (accessResult.reason === "ACTIVE_CONSENT" && accessResult.consent) {
        // When consent grants access, use accessResult.consent.recordIds:
        // - If non-empty, only those specific medical records are accessible,
        //   and appointments, encounters, and prescriptions are omitted.
        // - If recordIds is empty, it indicates general/unrestricted consent to all patient records.
        if (accessResult.consent.recordIds && accessResult.consent.recordIds.length > 0) {
          activeConsentRecordIds = accessResult.consent.recordIds;
        }
      }
    } else if (requestingUser.role !== "ADMIN") {
      throw AppError.forbidden("Access denied to patient medical records");
    }

    const isRestrictedConsent =
      activeConsentRecordIds !== null && activeConsentRecordIds.length > 0;
    const recordFilter: Record<string, unknown> = { patientId: patient._id };
    if (isRestrictedConsent && activeConsentRecordIds) {
      recordFilter._id = { $in: activeConsentRecordIds };
    }

    // Parallel fetch of clinical records
    const [appointments, encounters, prescriptions, records] = await Promise.all([
      isRestrictedConsent
        ? Promise.resolve([])
        : Appointment.find({ patientId: patient._id })
            .populate("doctorId", "specialization")
            .sort({ startAt: -1 }),
      isRestrictedConsent
        ? Promise.resolve([])
        : Encounter.find({ patientId: patient._id })
            .populate("doctorId", "specialization")
            .sort({ createdAt: -1 }),
      isRestrictedConsent
        ? Promise.resolve([])
        : Prescription.find({ patientId: patient._id })
            .populate("doctorId", "specialization")
            .sort({ createdAt: -1 }),
      MedicalRecord.find(recordFilter).sort({ createdAt: -1 }),
    ]);

    const timeline: TimelineItem[] = [];

    for (const appt of appointments) {
      timeline.push({
        id: appt._id.toString(),
        type: "APPOINTMENT",
        timestamp: appt.startAt,
        summary: `Appointment (${appt.type}) - Status: ${appt.status}`,
        data: appt,
      });
    }

    for (const enc of encounters) {
      timeline.push({
        id: enc._id.toString(),
        type: "ENCOUNTER",
        timestamp: enc.createdAt,
        summary: `Consultation Encounter - Diagnosis: ${enc.diagnosis.join(", ") || "General"}`,
        data: enc,
      });
    }

    for (const rx of prescriptions) {
      timeline.push({
        id: rx._id.toString(),
        type: "PRESCRIPTION",
        timestamp: rx.createdAt,
        summary: `Prescription with ${rx.items.length} item(s)`,
        data: rx,
      });
    }

    for (const rec of records) {
      timeline.push({
        id: rec._id.toString(),
        type: "RECORD",
        timestamp: rec.createdAt,
        summary: `Medical Record: ${rec.title} (${rec.type})`,
        data: rec,
      });
    }

    // Sort descending by timestamp
    timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // Mandatory Audit Trail
    await AuditService.log({
      actorId: requestingUser.id,
      role: requestingUser.role,
      action: "PATIENT_TIMELINE_VIEWED",
      resourceType: "Patient",
      resourceId: patient._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
      diff: { itemsRetrieved: timeline.length },
    });

    return {
      patient: {
        id: patient._id.toString(),
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        allergies: patient.allergies || [],
        chronicConditions: patient.chronicConditions || [],
      },
      timeline,
    };
  }
}

import crypto from "node:crypto";
import mongoose from "mongoose";
import { Consent, IConsent } from "./consent.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { Patient } from "../patients/patient.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";
import { CreateConsentInput } from "@medicare360/shared";

export class ConsentService {
  static async createConsent(
    patientUserId: string,
    input: CreateConsentInput,
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<IConsent> {
    const patient = await Patient.findOne({ userId: patientUserId });
    if (!patient) {
      throw AppError.notFound("Patient record not found");
    }

    let doctorObjectId: mongoose.Types.ObjectId | null = null;
    if (input.grantedToDoctorId) {
      const doctor = await Doctor.findById(input.grantedToDoctorId);
      if (!doctor) {
        throw AppError.notFound("Doctor not found");
      }
      doctorObjectId = doctor._id;
    }

    const accessCode = crypto.randomBytes(8).toString("hex").toUpperCase();
    const expiresInHours = input.expiresInHours || 24;
    const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000);

    const consent = await Consent.create({
      patientId: patient._id,
      grantedToDoctorId: doctorObjectId,
      accessCode,
      recordIds: (input.recordIds || []).map((id) => new mongoose.Types.ObjectId(id)),
      expiresAt,
      revokedAt: null,
    });

    await AuditService.log({
      actorId: patientUserId,
      role: "PATIENT",
      action: "CONSENT_GRANTED",
      resourceType: "Consent",
      resourceId: consent._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
      diff: {
        grantedToDoctorId: doctorObjectId?.toString(),
        expiresAt,
        recordCount: consent.recordIds.length,
      },
    });

    return consent;
  }

  static async revokeConsent(
    patientUserId: string,
    consentId: string,
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<IConsent> {
    const patient = await Patient.findOne({ userId: patientUserId });
    if (!patient) {
      throw AppError.notFound("Patient record not found");
    }

    const consent = await Consent.findOne({
      _id: consentId,
      patientId: patient._id,
    });

    if (!consent) {
      throw AppError.notFound("Consent not found");
    }

    if (consent.revokedAt) {
      return consent;
    }

    consent.revokedAt = new Date();
    await consent.save();

    await AuditService.log({
      actorId: patientUserId,
      role: "PATIENT",
      action: "CONSENT_REVOKED",
      resourceType: "Consent",
      resourceId: consent._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
    });

    return consent;
  }

  static async getPatientConsents(patientUserId: string): Promise<IConsent[]> {
    const patient = await Patient.findOne({ userId: patientUserId });
    if (!patient) {
      throw AppError.notFound("Patient record not found");
    }

    return Consent.find({ patientId: patient._id })
      .populate("grantedToDoctorId", "specialization")
      .sort({ createdAt: -1 });
  }

  static async checkDoctorAccess(
    doctorId: mongoose.Types.ObjectId | string,
    patientId: mongoose.Types.ObjectId | string
  ): Promise<{
    hasAccess: boolean;
    reason?: "DIRECT_RELATIONSHIP" | "ACTIVE_CONSENT";
    consent?: IConsent;
  }> {
    const hasRelationship = await Appointment.exists({
      doctorId: new mongoose.Types.ObjectId(doctorId),
      patientId: new mongoose.Types.ObjectId(patientId),
      status: { $in: ["BOOKED", "CHECKED_IN", "IN_CONSULT", "COMPLETED"] },
    });

    if (hasRelationship) {
      return { hasAccess: true, reason: "DIRECT_RELATIONSHIP" };
    }

    const activeConsent = await Consent.findOne({
      patientId: new mongoose.Types.ObjectId(patientId),
      grantedToDoctorId: new mongoose.Types.ObjectId(doctorId),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (activeConsent) {
      return { hasAccess: true, reason: "ACTIVE_CONSENT", consent: activeConsent };
    }

    return { hasAccess: false };
  }

  static async validateAccessCode(
    accessCode: string,
    actorInfo?: {
      actorId?: string;
      role?: string;
      ip?: string;
      userAgent?: string;
      doctorId?: string;
    }
  ): Promise<IConsent> {
    const consent = await Consent.findOne({
      accessCode: accessCode.trim().toUpperCase(),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).populate("patientId", "dob gender bloodGroup allergies chronicConditions");

    if (!consent) {
      throw AppError.forbidden("Access code is invalid, expired, or has been revoked");
    }

    if (consent.grantedToDoctorId) {
      if (!actorInfo?.doctorId || consent.grantedToDoctorId.toString() !== actorInfo.doctorId) {
        throw AppError.forbidden("This consent code was granted to a different doctor");
      }
    }

    await AuditService.log({
      actorId: actorInfo?.actorId,
      role: actorInfo?.role,
      action: "CONSENT_CODE_ACCESSED",
      resourceType: "Consent",
      resourceId: consent._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
    });

    return consent;
  }
}

import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  Prescription,
  IPrescription,
  ISafetyWarning,
  IPrescriptionItem,
} from "./prescription.model.js";
import { Encounter } from "./encounter.model.js";
import { Medicine, Interaction } from "./medicine.model.js";
import { Patient } from "../patients/patient.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { ConsentService } from "./consent.service.js";
import { escapeRegex } from "./clinical.service.js";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";
import { CreatePrescriptionInput } from "@medicare360/shared";

export class PrescriptionService {
  static async checkSafety(
    patientId: mongoose.Types.ObjectId | string,
    items: IPrescriptionItem[]
  ): Promise<ISafetyWarning[]> {
    const patient = await Patient.findById(patientId);
    const allergies = (patient?.allergies || []).map((a) => a.trim().toLowerCase());

    const resolvedItems: IPrescriptionItem[] = [];

    for (const item of items) {
      let med = null;
      if (item.medicineId) {
        med = await Medicine.findById(item.medicineId);
      }
      if (!med && item.name) {
        const escaped = escapeRegex(item.name.trim());
        med = await Medicine.findOne({
          $or: [
            { name: { $regex: `^${escaped}$`, $options: "i" } },
            { genericName: { $regex: `^${escaped}$`, $options: "i" } },
          ],
        });
      }

      resolvedItems.push({
        ...item,
        medicineId:
          med?._id || (item.medicineId ? new mongoose.Types.ObjectId(item.medicineId) : undefined),
        name: item.name || med?.name || "Unknown",
        genericName: item.genericName || med?.genericName || "",
        drugClass: item.drugClass || med?.drugClass || "",
      });
    }

    const warnings: ISafetyWarning[] = [];

    // 1. Allergy Check
    for (const item of resolvedItems) {
      const name = item.name.toLowerCase();
      const generic = (item.genericName || "").toLowerCase();
      const drugClass = (item.drugClass || "").toLowerCase();

      for (const allergy of allergies) {
        if (!allergy) continue;
        const hasName = name.length > 0;
        const hasGeneric = generic.length > 0;
        const hasDrugClass = drugClass.length > 0;

        const isMatch =
          (hasName && (name.includes(allergy) || allergy.includes(name))) ||
          (hasGeneric && (generic.includes(allergy) || allergy.includes(generic))) ||
          (hasDrugClass && (drugClass.includes(allergy) || allergy.includes(drugClass))) ||
          (allergy.includes("penicillin") &&
            ((hasName && name.includes("amoxicillin")) ||
              (hasGeneric && generic.includes("amoxicillin")) ||
              (hasDrugClass && drugClass.includes("penicillin"))));

        if (isMatch) {
          warnings.push({
            type: "ALLERGY",
            severity: "CONTRAINDICATED",
            message: `Patient has documented allergy to "${allergy}". Prescribed: "${item.name}" (${item.genericName || ""} - ${item.drugClass || ""}).`,
            details: {
              allergy,
              item: item.name,
              drugClass: item.drugClass,
              genericName: item.genericName,
            },
          });
          break;
        }
      }
    }

    // 2. Duplicate Drug Class Check
    const classMap = new Map<string, { originalClass: string; names: string[] }>();
    for (const item of resolvedItems) {
      if (item.drugClass && item.drugClass.trim()) {
        const key = item.drugClass.trim().toLowerCase();
        const existing = classMap.get(key) || { originalClass: item.drugClass.trim(), names: [] };
        existing.names.push(item.name);
        classMap.set(key, existing);
      }
    }

    for (const { originalClass, names } of classMap.values()) {
      if (names.length > 1) {
        warnings.push({
          type: "DUPLICATE_CLASS",
          severity: "MAJOR",
          message: `Multiple medications prescribed with the same drug class: "${originalClass}" (${names.join(", ")}).`,
          details: { drugClass: originalClass, medications: names },
        });
      }
    }

    // 3. Drug Interaction Check (pairwise against Interaction catalogue)
    for (let i = 0; i < resolvedItems.length; i++) {
      for (let j = i + 1; j < resolvedItems.length; j++) {
        const itemA = resolvedItems[i]!;
        const itemB = resolvedItems[j]!;

        if (itemA.drugClass && itemB.drugClass) {
          const interaction = await Interaction.findOne({
            $or: [
              { drugClassA: itemA.drugClass, drugClassB: itemB.drugClass },
              { drugClassA: itemB.drugClass, drugClassB: itemA.drugClass },
            ],
          });

          if (interaction) {
            warnings.push({
              type: "INTERACTION",
              severity: interaction.severity,
              message: `Potential drug interaction between "${itemA.name}" and "${itemB.name}": ${interaction.note}`,
              details: {
                drugA: itemA.name,
                drugB: itemB.name,
                severity: interaction.severity,
                note: interaction.note,
              },
            });
          }
        }
      }
    }

    return warnings;
  }

  static async createPrescription(
    doctorUserId: string,
    input: CreatePrescriptionInput,
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<IPrescription> {
    const doctor = await Doctor.findOne({ userId: doctorUserId });
    if (!doctor) {
      throw AppError.notFound("Doctor profile not found");
    }

    const encounter = await Encounter.findById(input.encounterId);
    if (!encounter) {
      throw AppError.notFound("Encounter not found");
    }

    if (encounter.doctorId.toString() !== doctor._id.toString()) {
      throw AppError.forbidden("You can only prescribe for your own clinical encounters");
    }

    // Safety checks
    const rawItems: IPrescriptionItem[] = input.items.map((i) => ({
      medicineId: i.medicineId ? new mongoose.Types.ObjectId(i.medicineId) : undefined,
      name: i.name,
      genericName: i.genericName,
      drugClass: i.drugClass,
      dose: i.dose,
      frequency: i.frequency,
      durationDays: i.durationDays,
      instructions: i.instructions || "",
    }));

    const warnings = await this.checkSafety(encounter.patientId, rawItems);

    if (warnings.length > 0 && !input.overrideAcknowledged) {
      throw new AppError(
        "Prescription contains clinical safety warnings that must be explicitly acknowledged.",
        400,
        "SAFETY_WARNINGS_DETECTED",
        { warnings }
      );
    }

    // Cryptographic verification hash
    const verificationHash = crypto
      .createHash("sha256")
      .update(
        `${encounter._id}-${encounter.patientId}-${doctor._id}-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`
      )
      .digest("hex");

    const prescription = await Prescription.create({
      encounterId: encounter._id,
      appointmentId: encounter.appointmentId,
      patientId: encounter.patientId,
      doctorId: doctor._id,
      items: rawItems,
      warnings,
      overrideAcknowledged: !!input.overrideAcknowledged,
      overrideReason: input.overrideReason || "",
      verificationHash,
    });

    if (warnings.length > 0 && input.overrideAcknowledged) {
      await AuditService.log({
        actorId: doctorUserId,
        role: "DOCTOR",
        action: "PRESCRIPTION_OVERRIDE",
        resourceType: "Prescription",
        resourceId: prescription._id.toString(),
        ip: actorInfo?.ip,
        userAgent: actorInfo?.userAgent,
        diff: {
          warningsCount: warnings.length,
          warnings,
          overrideReason: input.overrideReason,
        },
      });
    }

    await AuditService.log({
      actorId: doctorUserId,
      role: "DOCTOR",
      action: "PRESCRIPTION_CREATED",
      resourceType: "Prescription",
      resourceId: prescription._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
      diff: { itemsCount: rawItems.length, verificationHash },
    });

    return prescription;
  }

  static async getPrescriptionById(
    prescriptionId: string,
    requestingUser: { id: string; role: string }
  ): Promise<IPrescription> {
    const prescription = await Prescription.findById(prescriptionId)
      .populate("doctorId", "specialization qualifications")
      .populate("patientId");

    if (!prescription) {
      throw AppError.notFound("Prescription not found");
    }

    if (requestingUser.role === "PATIENT") {
      const patient = await Patient.findById(prescription.patientId);
      if (!patient || patient.userId.toString() !== requestingUser.id) {
        throw AppError.forbidden("Access denied to this prescription");
      }
    } else if (requestingUser.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ userId: requestingUser.id });
      if (!doctor) {
        throw AppError.notFound("Doctor profile not found");
      }
      if (prescription.doctorId.toString() !== doctor._id.toString()) {
        const hasAccess = await ConsentService.checkDoctorAccess(
          doctor._id,
          prescription.patientId
        );
        if (!hasAccess.hasAccess) {
          throw AppError.forbidden("Access denied to this prescription");
        }
      }
    } else if (requestingUser.role !== "ADMIN") {
      throw AppError.forbidden("Access denied");
    }

    return prescription;
  }

  static async verifyPrescription(hash: string): Promise<{
    valid: boolean;
    doctorName?: string;
    specialization?: string;
    issuedAt?: Date;
    status?: string;
    message?: string;
  }> {
    if (!hash || typeof hash !== "string") {
      return { valid: false, message: "Invalid verification hash" };
    }

    const prescription = await Prescription.findOne({
      verificationHash: hash.trim(),
    }).populate<{ doctorId: { userId: { fullName: string }; specialization: string } }>({
      path: "doctorId",
      populate: { path: "userId", select: "fullName" },
    });

    if (!prescription) {
      return { valid: false, message: "Invalid or nonexistent prescription verification code" };
    }

    return {
      valid: true,
      doctorName: prescription.doctorId?.userId?.fullName || "Doctor",
      specialization: prescription.doctorId?.specialization || "Physician",
      issuedAt: prescription.createdAt,
      status: "VALID",
    };
  }
}

import { Encounter, IEncounter } from "./encounter.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Patient } from "../patients/patient.model.js";
import { ConsentService } from "./consent.service.js";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";
import { SaveEncounterInput } from "@medicare360/shared";

export class EncounterService {
  static async startEncounter(
    appointmentId: string,
    doctorUserId: string,
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<IEncounter> {
    const doctor = await Doctor.findOne({ userId: doctorUserId });
    if (!doctor) {
      throw AppError.notFound("Doctor profile not found");
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment not found");
    }

    if (appointment.doctorId.toString() !== doctor._id.toString()) {
      throw AppError.forbidden("You can only start consultations for your own appointments");
    }

    if (appointment.status === "IN_CONSULT") {
      // Preserve existing IN_CONSULT status without saving or reopening
    } else if (appointment.status === "BOOKED" || appointment.status === "CHECKED_IN") {
      appointment.status = "IN_CONSULT";
      await appointment.save();
    } else {
      throw AppError.badRequest(`Cannot start consultation on a ${appointment.status} appointment`);
    }

    let encounter = await Encounter.findOne({ appointmentId: appointment._id });
    if (!encounter) {
      encounter = await Encounter.create({
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        doctorId: doctor._id,
        status: "DRAFT",
        diagnosis: [],
        vitals: {},
      });
    }

    await AuditService.log({
      actorId: doctorUserId,
      role: "DOCTOR",
      action: "ENCOUNTER_STARTED",
      resourceType: "Encounter",
      resourceId: encounter._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
    });

    return encounter;
  }

  static async saveEncounter(
    encounterId: string,
    doctorUserId: string,
    data: SaveEncounterInput,
    actorInfo?: { ip?: string; userAgent?: string }
  ): Promise<IEncounter> {
    const doctor = await Doctor.findOne({ userId: doctorUserId });
    if (!doctor) {
      throw AppError.notFound("Doctor profile not found");
    }

    const encounter = await Encounter.findById(encounterId);
    if (!encounter) {
      throw AppError.notFound("Encounter not found");
    }

    if (encounter.doctorId.toString() !== doctor._id.toString()) {
      throw AppError.forbidden("You can only edit your own clinical encounters");
    }

    if (encounter.status === "COMPLETED") {
      throw AppError.badRequest("Cannot modify a completed encounter");
    }

    if (data.vitals !== undefined) {
      encounter.vitals = { ...encounter.vitals, ...data.vitals };
    }
    if (data.complaints !== undefined) {
      encounter.complaints = data.complaints;
    }
    if (data.diagnosis !== undefined) {
      encounter.diagnosis = data.diagnosis;
    }
    if (data.notes !== undefined) {
      encounter.notes = data.notes;
    }
    if (data.followUpDate !== undefined) {
      encounter.followUpDate = data.followUpDate ? new Date(data.followUpDate) : null;
    }

    const isCompleting = data.status === "COMPLETED";
    if (data.status) {
      encounter.status = data.status;
    }

    await encounter.save();

    if (isCompleting) {
      await Appointment.findByIdAndUpdate(encounter.appointmentId, {
        status: "COMPLETED",
      });
    }

    await AuditService.log({
      actorId: doctorUserId,
      role: "DOCTOR",
      action: isCompleting ? "ENCOUNTER_COMPLETED" : "ENCOUNTER_SAVED",
      resourceType: "Encounter",
      resourceId: encounter._id.toString(),
      ip: actorInfo?.ip,
      userAgent: actorInfo?.userAgent,
      diff: { status: encounter.status, diagnosis: encounter.diagnosis },
    });

    return encounter;
  }

  static async getEncounter(
    encounterId: string,
    requestingUser: { id: string; role: string }
  ): Promise<IEncounter> {
    const encounter = await Encounter.findById(encounterId)
      .populate("doctorId", "specialization")
      .populate("appointmentId");

    if (!encounter) {
      throw AppError.notFound("Encounter not found");
    }

    if (requestingUser.role === "PATIENT") {
      const patient = await Patient.findById(encounter.patientId);
      if (!patient || patient.userId.toString() !== requestingUser.id) {
        throw AppError.forbidden("Access denied to this encounter");
      }
    } else if (requestingUser.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ userId: requestingUser.id });
      if (!doctor) {
        throw AppError.notFound("Doctor profile not found");
      }
      const doctorRef = encounter.doctorId as unknown as { _id?: { toString(): string } };
      const ownerDoctorId = doctorRef?._id
        ? doctorRef._id.toString()
        : encounter.doctorId.toString();
      if (ownerDoctorId !== doctor._id.toString()) {
        const accessResult = await ConsentService.checkDoctorAccess(
          doctor._id,
          encounter.patientId
        );
        if (!accessResult.hasAccess) {
          throw AppError.forbidden("Access denied to this encounter");
        }
      }
    } else if (requestingUser.role !== "ADMIN") {
      throw AppError.forbidden("Access denied");
    }

    return encounter;
  }
}

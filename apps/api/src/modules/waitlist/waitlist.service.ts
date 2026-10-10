import { Waitlist, IWaitlist } from "./waitlist.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Patient } from "../patients/patient.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { JoinWaitlistInput } from "@medicare360/shared";

export class WaitlistService {
  static async joinWaitlist(userId: string, input: JoinWaitlistInput): Promise<IWaitlist> {
    const doctor = await Doctor.findById(input.doctorId);
    if (!doctor || !doctor.isActive) {
      throw AppError.notFound("Doctor not found or inactive");
    }

    const patient = await Patient.findOne({ userId });
    if (!patient) {
      throw AppError.notFound("Patient profile not found");
    }

    // Check if already on waitlist for this date
    const existing = await Waitlist.findOne({
      doctorId: doctor._id,
      patientId: patient._id,
      date: input.date,
      status: "ACTIVE",
    });

    if (existing) {
      return existing;
    }

    const entry = await Waitlist.create({
      patientId: patient._id,
      doctorId: doctor._id,
      date: input.date,
      status: "ACTIVE",
    });

    return entry;
  }

  static async getDoctorWaitlist(doctorId: string, date: string): Promise<IWaitlist[]> {
    return Waitlist.find({
      doctorId,
      date,
      status: "ACTIVE",
    })
      .sort({ createdAt: 1 })
      .populate("patientId", "userId bloodGroup gender");
  }
}

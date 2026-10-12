import { z } from "zod";

export const WARD_PRICING: Record<string, number> = {
  "General Ward A": 1500,
  "Intensive Care Unit (ICU)": 6000,
  "Emergency Trauma Unit": 3000,
  "Deluxe Private Suite": 4500,
};

export const AdmitPatientSchema = z.object({
  bedId: z.string().min(1, "Bed ID is required"),
  patientId: z.string().optional(),
  patientName: z.string().min(1, "Patient name is required").trim(),
  patientPhone: z.string().trim().optional(),
  doctorId: z.string().optional(),
  admissionReason: z.string().min(1, "Admission reason is required").trim(),
  notes: z.string().trim().optional(),
});
export type AdmitPatientInput = z.infer<typeof AdmitPatientSchema>;

export const TransferBedSchema = z.object({
  fromBedId: z.string().min(1, "Source Bed ID is required"),
  toBedId: z.string().min(1, "Target Bed ID is required"),
  reason: z.string().min(1, "Transfer reason is required").trim(),
});
export type TransferBedInput = z.infer<typeof TransferBedSchema>;

export const DischargePatientSchema = z.object({
  bedId: z.string().min(1, "Bed ID is required"),
  dischargeDiagnosis: z.string().min(1, "Discharge diagnosis is required").trim(),
  dischargeNotes: z.string().min(1, "Discharge summary notes are required").trim(),
  followUpDate: z.string().optional(),
  paymentMethod: z.enum(["CASH", "RAZORPAY", "PENDING"]).default("CASH"),
});
export type DischargePatientInput = z.infer<typeof DischargePatientSchema>;

export const BedOccupancyStatsSchema = z.object({
  totalBeds: z.number().int().nonnegative(),
  occupiedBeds: z.number().int().nonnegative(),
  freeBeds: z.number().int().nonnegative(),
  cleaningBeds: z.number().int().nonnegative(),
  occupancyRate: z.number().min(0).max(100),
  wardBreakdown: z.array(
    z.object({
      ward: z.string(),
      total: z.number().int().nonnegative(),
      occupied: z.number().int().nonnegative(),
      free: z.number().int().nonnegative(),
      cleaning: z.number().int().nonnegative(),
      occupancyRate: z.number().min(0).max(100),
      dailyRate: z.number().nonnegative(),
    })
  ),
});
export type BedOccupancyStats = z.infer<typeof BedOccupancyStatsSchema>;

export const TeleconsultRoomDetailsSchema = z.object({
  appointmentId: z.string(),
  patientName: z.string(),
  doctorName: z.string(),
  isEligible: z.boolean(),
  iceServers: z.array(
    z.object({
      urls: z.union([z.string(), z.array(z.string())]),
    })
  ),
  isCallActive: z.boolean(),
  callWindowStart: z.string(),
  callWindowEnd: z.string(),
});
export type TeleconsultRoomDetails = z.infer<typeof TeleconsultRoomDetailsSchema>;

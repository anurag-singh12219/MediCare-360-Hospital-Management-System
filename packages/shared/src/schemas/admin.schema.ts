import { z } from "zod";
import { BedStatus } from "../enums/index.js";

export const AuditFilterQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  action: z.string().optional(),
  resourceType: z.string().optional(),
  actorEmail: z.string().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
});
export type AuditFilterQuery = z.infer<typeof AuditFilterQuerySchema>;

export const BedStatusSchema = z.nativeEnum(BedStatus);

export const UpdateBedStatusSchema = z.object({
  status: BedStatusSchema,
  patientName: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});
export type UpdateBedStatusInput = z.infer<typeof UpdateBedStatusSchema>;

export const UpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
});
export type UpdateUserStatusInput = z.infer<typeof UpdateUserStatusSchema>;

export const SystemSettingsSchema = z.object({
  clinicName: z.string().min(1).default("MediCare 360 Super Specialty Hospital"),
  clinicAddress: z.string().min(1).default("Sector 62, Institutional Area, Noida, UP - 201309"),
  emergencyPhone: z.string().min(1).default("+91 1800-360-9999"),
  defaultSlotDurationMin: z.number().int().positive().default(15),
  gstPercentage: z.number().nonnegative().default(18),
  cancellationRefundCutoffHours: z.number().int().positive().default(24),
});
export type SystemSettings = z.infer<typeof SystemSettingsSchema>;

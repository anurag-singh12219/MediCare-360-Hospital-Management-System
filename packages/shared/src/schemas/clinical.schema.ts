import { z } from "zod";
import { EncounterStatus, RecordType } from "../enums/index.js";

export const VitalsSchema = z.object({
  bp: z
    .string()
    .regex(/^\d{2,3}\/\d{2,3}$/, "BP must be in format like 120/80")
    .optional(),
  pulse: z.number().int().min(30).max(250).optional(),
  temp: z.number().min(80).max(115).optional(), // Fahrenheit
  spo2: z.number().min(50).max(100).optional(), // %
  weight: z.number().positive().max(500).optional(), // kg
});

export type Vitals = z.infer<typeof VitalsSchema>;

export const StartEncounterSchema = z.object({
  appointmentId: z.string().min(1, "Appointment ID is required"),
});

export const SaveEncounterSchema = z.object({
  vitals: VitalsSchema.optional(),
  complaints: z.string().max(2000).optional(),
  diagnosis: z.array(z.string().min(1)).optional(),
  notes: z.string().max(5000).optional(),
  followUpDate: z.string().datetime().optional().nullable(),
  status: z.enum([EncounterStatus.DRAFT, EncounterStatus.COMPLETED]).optional(),
});

export type SaveEncounterInput = z.infer<typeof SaveEncounterSchema>;

export const PrescriptionItemSchema = z.object({
  medicineId: z.string().optional(),
  name: z.string().min(1, "Medicine name is required"),
  genericName: z.string().optional(),
  drugClass: z.string().optional(),
  dose: z.string().min(1, "Dose is required (e.g. 500mg, 1 tablet)"),
  frequency: z.string().min(1, "Frequency is required (e.g. 1-0-1, OD, BD, TDS)"),
  durationDays: z.number().int().positive().max(365, "Duration cannot exceed 365 days"),
  instructions: z.string().max(500).optional(),
});

export type PrescriptionItem = z.infer<typeof PrescriptionItemSchema>;

export const CreatePrescriptionSchema = z.object({
  encounterId: z.string().min(1, "Encounter ID is required"),
  items: z.array(PrescriptionItemSchema).min(1, "At least one medicine item is required"),
  overrideAcknowledged: z.boolean().default(false),
  overrideReason: z.string().max(1000).optional(),
});

export type CreatePrescriptionInput = z.infer<typeof CreatePrescriptionSchema>;

export const CreateConsentSchema = z.object({
  grantedToDoctorId: z.string().optional(),
  recordIds: z.array(z.string()).default([]),
  expiresInHours: z.number().int().positive().max(720).default(24), // max 30 days, default 24 hours
});

export type CreateConsentInput = z.infer<typeof CreateConsentSchema>;

export const CreateRecordSchema = z.object({
  patientId: z.string().min(1, "Patient ID is required"),
  type: z.enum([RecordType.REPORT, RecordType.SCAN, RecordType.OTHER]),
  title: z.string().min(2, "Title is required").max(200),
  description: z.string().max(1000).optional(),
  fileUrl: z.string().url("Valid file URL is required"),
  fileType: z.string().optional(),
  fileSize: z.number().positive().optional(),
  tags: z.array(z.string()).default([]),
});

export type CreateRecordInput = z.infer<typeof CreateRecordSchema>;

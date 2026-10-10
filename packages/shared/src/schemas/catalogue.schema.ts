import { z } from "zod";

export const CreateDepartmentInputSchema = z.object({
  name: z.string().min(2, "Department name must be at least 2 characters").trim(),
  description: z.string().min(5, "Description must be at least 5 characters").trim(),
  icon: z.string().optional().default("Stethoscope"),
});
export type CreateDepartmentInput = z.infer<typeof CreateDepartmentInputSchema>;

export const UpdateDepartmentInputSchema = CreateDepartmentInputSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateDepartmentInput = z.infer<typeof UpdateDepartmentInputSchema>;

export const AvailabilityRuleInputSchema = z.object({
  weekday: z.number().int().min(0).max(6), // 0=Sunday, 6=Saturday
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Start time must be HH:mm"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "End time must be HH:mm"),
  mode: z.enum(["IN_PERSON", "TELE"]).default("IN_PERSON"),
});
export type AvailabilityRuleInput = z.infer<typeof AvailabilityRuleInputSchema>;

export const SetAvailabilityInputSchema = z.object({
  rules: z.array(AvailabilityRuleInputSchema),
  slotDurationMin: z.number().int().min(10).max(120).default(30),
});
export type SetAvailabilityInput = z.infer<typeof SetAvailabilityInputSchema>;

export const CreateLeaveInputSchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "From date must be YYYY-MM-DD"),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "To date must be YYYY-MM-DD"),
  reason: z.string().min(2, "Reason required").trim(),
});
export type CreateLeaveInput = z.infer<typeof CreateLeaveInputSchema>;

export const DoctorFilterQuerySchema = z.object({
  departmentId: z.string().optional(),
  search: z.string().optional(),
  language: z.string().optional(),
  minFee: z.coerce.number().nonnegative().optional(),
  maxFee: z.coerce.number().nonnegative().optional(),
  minExperience: z.coerce.number().nonnegative().optional(),
  availableOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .default(20)
    .transform((val) => Math.min(val, 50)),
  sortBy: z.enum(["fee_asc", "fee_desc", "experience_desc", "rating_desc"]).default("rating_desc"),
});
export type DoctorFilterQuery = z.infer<typeof DoctorFilterQuerySchema>;

export const UpdateDoctorProfileInputSchema = z.object({
  bio: z.string().min(10).optional(),
  consultationFee: z.number().int().positive().optional(),
  languages: z.array(z.string()).optional(),
  specialization: z.string().optional(),
  qualifications: z.string().optional(),
  experienceYears: z.number().int().nonnegative().optional(),
  imageUrl: z.string().url().optional(),
});
export type UpdateDoctorProfileInput = z.infer<typeof UpdateDoctorProfileInputSchema>;

export const CreatePackageInputSchema = z.object({
  name: z.string().min(2).trim(),
  description: z.string().min(5).trim(),
  price: z.number().int().positive(),
  instructions: z.array(z.string()).default([]),
  departmentId: z.string().optional(),
  imageUrl: z.string().optional(),
});
export type CreatePackageInput = z.infer<typeof CreatePackageInputSchema>;

export const SlotSchema = z.object({
  doctorId: z.string(),
  startAt: z.string().datetime(), // ISO UTC string
  endAt: z.string().datetime(), // ISO UTC string
  displayTimeIst: z.string(), // "09:30"
  mode: z.enum(["IN_PERSON", "TELE"]),
  available: z.boolean(),
});
export type Slot = z.infer<typeof SlotSchema>;

import { z } from "zod";
import { UserRole, AppointmentStatus, AppointmentType } from "../enums/index.js";

export * from "./auth.schema.js";
export * from "./catalogue.schema.js";
export * from "./appointment.schema.js";
export * from "./payment.schema.js";
export * from "./invoice.schema.js";
export * from "./clinical.schema.js";
export * from "./queue.schema.js";
export * from "./notification.schema.js";
export * from "./admin.schema.js";
export * from "./analytics.schema.js";
export * from "./triage.schema.js";
export * from "./ipd.schema.js";

export const UserRoleSchema = z.nativeEnum(UserRole);
export const AppointmentStatusSchema = z.nativeEnum(AppointmentStatus);
export const AppointmentTypeSchema = z.nativeEnum(AppointmentType);

export const HealthCheckDataSchema = z.object({
  status: z.enum(["healthy", "degraded", "down"]),
  uptime: z.number().nonnegative(),
  timestamp: z.string().datetime(),
  version: z.string(),
  services: z.object({
    database: z.enum(["connected", "disconnected"]),
    redis: z.enum(["connected", "disconnected"]),
  }),
});
export type HealthCheckData = z.infer<typeof HealthCheckDataSchema>;

export const ApiSuccessResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.literal(true),
    data: dataSchema,
    meta: z.record(z.unknown()).optional(),
  });

export const ApiErrorDetailsSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiErrorDetails = z.infer<typeof ApiErrorDetailsSchema>;

export const ApiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: ApiErrorDetailsSchema,
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

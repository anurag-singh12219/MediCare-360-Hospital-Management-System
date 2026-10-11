import { z } from "zod";
import { QueueTicketStatus } from "../enums/index.js";

export const CheckInQueueInputSchema = z.object({
  appointmentId: z.string().min(1, "Appointment ID is required"),
});

export type CheckInQueueInput = z.infer<typeof CheckInQueueInputSchema>;

export const CallNextTicketSchema = z.object({
  doctorId: z.string().min(1, "Doctor ID is required"),
});

export type CallNextTicketInput = z.infer<typeof CallNextTicketSchema>;

export const PublicQueueStatusSchema = z.object({
  appointmentId: z.string(),
  tokenNumber: z.number().int().positive(),
  status: z.nativeEnum(QueueTicketStatus),
  positionAhead: z.number().int().nonnegative(),
  estimatedWaitMinutes: z.number().int().nonnegative(),
  doctorName: z.string(),
  departmentName: z.string().optional(),
});

export type PublicQueueStatus = z.infer<typeof PublicQueueStatusSchema>;

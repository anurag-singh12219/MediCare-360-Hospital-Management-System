import { z } from "zod";
import { AppointmentType } from "../enums/index.js";

export const HoldSlotInputSchema = z.object({
  doctorId: z.string().min(1, "Doctor ID is required"),
  startAt: z.string().datetime({ message: "startAt must be a valid ISO UTC date string" }),
  type: z
    .enum([
      AppointmentType.CONSULT,
      AppointmentType.PACKAGE,
      AppointmentType.TELE,
      AppointmentType.FOLLOWUP,
    ])
    .default(AppointmentType.CONSULT),
  packageId: z.string().optional(),
});
export type HoldSlotInput = z.infer<typeof HoldSlotInputSchema>;

export const ConfirmOnlineBookingInputSchema = z.object({
  appointmentId: z.string().min(1, "Appointment ID is required"),
  razorpayOrderId: z.string().min(1, "Razorpay Order ID is required"),
  razorpayPaymentId: z.string().min(1, "Razorpay Payment ID is required"),
  razorpaySignature: z.string().min(1, "Razorpay Signature is required"),
});
export type ConfirmOnlineBookingInput = z.infer<typeof ConfirmOnlineBookingInputSchema>;

export const WalkinBookingInputSchema = z.object({
  doctorId: z.string().min(1, "Doctor ID is required"),
  patientId: z.string().min(1, "Patient ID is required"),
  startAt: z.string().datetime({ message: "startAt must be a valid ISO UTC date string" }),
  type: z
    .enum([
      AppointmentType.CONSULT,
      AppointmentType.PACKAGE,
      AppointmentType.TELE,
      AppointmentType.FOLLOWUP,
    ])
    .default(AppointmentType.CONSULT),
  packageId: z.string().optional(),
  paymentMethod: z.enum(["CASH", "UPI", "CARD"]).default("CASH"),
  amountPaid: z.number().nonnegative("Amount paid cannot be negative"),
});
export type WalkinBookingInput = z.infer<typeof WalkinBookingInputSchema>;

export const CancelAppointmentInputSchema = z.object({
  reason: z.string().min(3, "Cancellation reason must be at least 3 characters").trim(),
});
export type CancelAppointmentInput = z.infer<typeof CancelAppointmentInputSchema>;

export const RescheduleAppointmentInputSchema = z.object({
  newStartAt: z.string().datetime({ message: "newStartAt must be a valid ISO UTC date string" }),
  reason: z.string().optional(),
});
export type RescheduleAppointmentInput = z.infer<typeof RescheduleAppointmentInputSchema>;

export const JoinWaitlistInputSchema = z.object({
  doctorId: z.string().min(1, "Doctor ID is required"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
});
export type JoinWaitlistInput = z.infer<typeof JoinWaitlistInputSchema>;

import { z } from "zod";

export const CreatePaymentOrderInputSchema = z.object({
  appointmentId: z.string().min(1, "Appointment ID is required"),
});
export type CreatePaymentOrderInput = z.infer<typeof CreatePaymentOrderInputSchema>;

export const VerifyPaymentInputSchema = z.object({
  appointmentId: z.string().min(1, "Appointment ID is required"),
  razorpayOrderId: z.string().min(1, "razorpayOrderId is required"),
  razorpayPaymentId: z.string().min(1, "razorpayPaymentId is required"),
  razorpaySignature: z.string().min(1, "razorpaySignature is required"),
});
export type VerifyPaymentInput = z.infer<typeof VerifyPaymentInputSchema>;

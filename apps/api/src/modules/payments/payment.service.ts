import { Payment, ProcessedWebhook, IPayment } from "./payment.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Package } from "../packages/package.model.js";
import { PaymentGatewayService } from "../../config/razorpay.js";
import { AppointmentService } from "../appointments/appointment.service.js";
import { InvoiceService } from "../invoices/invoice.service.js";
import { PaymentReconciliationService } from "./payment.reconcile.service.js";
import { AppError } from "../../common/errors/AppError.js";
import { env } from "../../config/env.js";
import {
  AppointmentStatus,
  PaymentStatus,
  PaymentProviderType,
  CreatePaymentOrderInput,
  VerifyPaymentInput,
} from "@medicare360/shared";

export class PaymentService {
  /**
   * Generates a payment order for an appointment.
   * Computes the amount strictly on the server from Doctor fee or Package price.
   */
  static async createOrder(input: CreatePaymentOrderInput): Promise<{
    orderId: string;
    amount: number; // in paise
    currency: string;
    keyId: string;
    payment: IPayment;
  }> {
    const appointment = await Appointment.findById(input.appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment reservation not found");
    }

    if (appointment.status !== AppointmentStatus.HELD) {
      throw AppError.badRequest(
        `Cannot create payment order for appointment with status ${appointment.status}`
      );
    }

    // Compute fee directly from DB (never trust client)
    let feeInInr = 0;
    if (appointment.packageId) {
      const pkg = await Package.findById(appointment.packageId);
      if (!pkg) throw AppError.notFound("Health package not found");
      feeInInr = pkg.price;
    } else {
      const doctor = await Doctor.findById(appointment.doctorId);
      if (!doctor) throw AppError.notFound("Doctor not found");
      feeInInr = doctor.consultationFee;
    }

    const orderResult = await PaymentGatewayService.createOrder(
      feeInInr,
      `appt_${appointment._id.toString()}`
    );

    const payment = await Payment.create({
      appointmentId: appointment._id,
      patientId: appointment.patientId,
      amount: feeInInr,
      currency: orderResult.currency,
      provider: PaymentProviderType.RAZORPAY,
      status: PaymentStatus.PENDING,
      razorpayOrderId: orderResult.id,
    });

    return {
      orderId: orderResult.id,
      amount: orderResult.amount,
      currency: orderResult.currency,
      keyId: env.RAZORPAY_KEY_ID,
      payment,
    };
  }

  /**
   * Verifies Razorpay payment signature and activates the appointment
   */
  static async verifyPayment(userId: string, input: VerifyPaymentInput) {
    const appointment = await AppointmentService.confirmOnlineBooking(userId, input);
    return appointment;
  }

  /**
   * Idempotent webhook handler with signature verification and replay prevention
   */
  static async handleWebhook(
    payloadRaw: string,
    signature: string,
    eventData: {
      id: string;
      event: string;
      payload?: {
        payment?: { entity?: { id: string; order_id?: string; amount?: number } };
        refund?: { entity?: { id: string; payment_id?: string; amount?: number } };
      };
    }
  ): Promise<{ received: boolean; alreadyProcessed?: boolean }> {
    // 1. Verify webhook HMAC signature
    const isValid = PaymentGatewayService.verifyWebhookSignature(payloadRaw, signature);
    if (!isValid) {
      throw AppError.badRequest("Invalid webhook signature verification failed");
    }

    // 2. Claim eventId upfront to prevent concurrent replay attacks
    try {
      await ProcessedWebhook.create({
        eventId: eventData.id,
        eventType: eventData.event,
      });
    } catch (err: unknown) {
      const mongoErr = err as { code?: number; message?: string };
      if (mongoErr.code === 11000 || mongoErr.message?.includes("E11000")) {
        return { received: true, alreadyProcessed: true };
      }
      throw err;
    }

    try {
      // 3. Process event types
      if (eventData.event === "payment.captured") {
        const pEntity = eventData.payload?.payment?.entity;
        if (pEntity) {
          const payment = await Payment.findOne({
            $or: [{ razorpayOrderId: pEntity.order_id }, { razorpayPaymentId: pEntity.id }],
          });

          if (payment) {
            payment.status = PaymentStatus.COMPLETED;
            payment.razorpayPaymentId = pEntity.id;
            await payment.save();

            if (payment.appointmentId) {
              const appt = await Appointment.findById(payment.appointmentId);
              if (appt) {
                if (appt.status === AppointmentStatus.HELD) {
                  appt.status = AppointmentStatus.BOOKED;
                  appt.holdExpiresAt = null;
                  await appt.save();
                  await InvoiceService.createInvoiceForAppointment(
                    appt._id.toString(),
                    payment._id.toString()
                  );
                } else if (appt.status === AppointmentStatus.CANCELLED) {
                  // RACE CONDITION RESOLUTION:
                  // Payment was captured late after hold expired/cancelled.
                  // Check if slot was re-booked by another patient
                  const conflict = await Appointment.findOne({
                    _id: { $ne: appt._id },
                    doctorId: appt.doctorId,
                    startAt: appt.startAt,
                    status: {
                      $in: [
                        AppointmentStatus.HELD,
                        AppointmentStatus.BOOKED,
                        AppointmentStatus.CHECKED_IN,
                        AppointmentStatus.IN_CONSULT,
                      ],
                    },
                  });

                  if (conflict) {
                    // Slot was already taken! Automatically issue 100% refund
                    const amountToRefund = payment.amount;
                    await PaymentGatewayService.refundPayment(pEntity.id, amountToRefund);
                    payment.status = PaymentStatus.REFUNDED;
                    payment.metadata = {
                      raceResolved: "AUTOMATIC_REFUND_SLOT_TAKEN",
                      note: "Slot hold expired and was re-booked before payment captured",
                    };
                    await payment.save();
                  } else {
                    // Slot is still free! Re-activate appointment to BOOKED
                    appt.status = AppointmentStatus.BOOKED;
                    appt.holdExpiresAt = null;
                    appt.cancellationReason = null;
                    appt.cancelledAt = null;
                    await appt.save();
                    await InvoiceService.createInvoiceForAppointment(
                      appt._id.toString(),
                      payment._id.toString()
                    );
                  }
                }
              }
            }
          }
        }
      } else if (eventData.event === "payment.failed") {
        const pEntity = eventData.payload?.payment?.entity;
        if (pEntity) {
          await Payment.updateOne(
            { razorpayOrderId: pEntity.order_id },
            { status: PaymentStatus.FAILED }
          );
        }
      } else if (eventData.event === "refund.processed") {
        const rEntity = eventData.payload?.refund?.entity;
        if (rEntity) {
          await Payment.updateOne(
            { razorpayPaymentId: rEntity.payment_id },
            {
              status: PaymentStatus.REFUNDED,
              refundId: rEntity.id,
              refundAmount: rEntity.amount ? Math.round(rEntity.amount / 100) : undefined,
              refundedAt: new Date(),
            }
          );
        }
      }

      return { received: true };
    } catch (error) {
      // If processing fails, delete the claim before propagating the failure so Razorpay can retry
      await ProcessedWebhook.deleteOne({ eventId: eventData.id }).catch(() => {});
      throw error;
    }
  }

  /**
   * Reconciles stale pending transactions
   */
  static async reconcileStalePayments() {
    return PaymentReconciliationService.reconcileStalePayments();
  }
}

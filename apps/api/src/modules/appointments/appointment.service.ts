import mongoose from "mongoose";
import { Appointment, IAppointment } from "./appointment.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Patient } from "../patients/patient.model.js";
import { Package } from "../packages/package.model.js";
import { Payment } from "../payments/payment.model.js";
import { Waitlist } from "../waitlist/waitlist.model.js";
import { SlotService } from "../availability/slot.service.js";
import { PaymentGatewayService } from "../../config/razorpay.js";
import { AppError } from "../../common/errors/AppError.js";
import { InvoiceService } from "../invoices/invoice.service.js";
import { User } from "../users/user.model.js";
import { IPayment } from "../payments/payment.model.js";
import {
  AppointmentStatus,
  AppointmentSource,
  PaymentStatus,
  PaymentProviderType,
  UserRole,
  HoldSlotInput,
  ConfirmOnlineBookingInput,
  WalkinBookingInput,
} from "@medicare360/shared";

function getIstDateStr(date: Date): string {
  const istMs = date.getTime() + 330 * 60 * 1000;
  const istDate = new Date(istMs);
  return `${istDate.getUTCFullYear()}-${String(istDate.getUTCMonth() + 1).padStart(2, "0")}-${String(istDate.getUTCDate()).padStart(2, "0")}`;
}

// Strict state transition map
const ALLOWED_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  [AppointmentStatus.HELD]: [AppointmentStatus.BOOKED, AppointmentStatus.CANCELLED],
  [AppointmentStatus.BOOKED]: [
    AppointmentStatus.CHECKED_IN,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.RESCHEDULED,
    AppointmentStatus.NO_SHOW,
  ],
  [AppointmentStatus.CHECKED_IN]: [AppointmentStatus.IN_CONSULT, AppointmentStatus.CANCELLED],
  [AppointmentStatus.IN_CONSULT]: [AppointmentStatus.COMPLETED],
  [AppointmentStatus.COMPLETED]: [],
  [AppointmentStatus.CANCELLED]: [],
  [AppointmentStatus.NO_SHOW]: [],
  [AppointmentStatus.RESCHEDULED]: [],
};

export class AppointmentService {
  /**
   * Calculates the refund percentage according to cancellation policy:
   * > 24 hours prior to appointment: 100% refund
   * 2 to 24 hours prior: 50% refund
   * < 2 hours prior: 0% refund
   */
  static calculateRefundPercentage(
    appointmentStartAt: Date,
    cancellationTime = new Date()
  ): number {
    const hoursRemaining =
      (appointmentStartAt.getTime() - cancellationTime.getTime()) / (1000 * 60 * 60);

    if (hoursRemaining > 24) return 1.0;
    if (hoursRemaining >= 2) return 0.5;
    return 0.0;
  }

  /**
   * Reserves a 5-minute temporary slot hold.
   * Relies on MongoDB partial unique index on { doctorId, startAt } for conflict prevention.
   */
  private static async validateSlotAvailability(doctorId: string, startAt: Date): Promise<void> {
    const dateStr = getIstDateStr(startAt);
    try {
      const slots = await SlotService.getDoctorSlots(doctorId, dateStr);
      if (slots && slots.length > 0) {
        const matching = slots.find(
          (s) => new Date(s.startAt).getTime() === startAt.getTime() && s.available
        );
        if (!matching) {
          throw AppError.badRequest(
            "Selected slot is not available or does not match doctor schedule"
          );
        }
      }
    } catch (err: unknown) {
      if (
        err instanceof AppError &&
        err.statusCode === 400 &&
        err.message.includes("Selected slot")
      ) {
        throw err;
      }
    }
  }

  /**
   * Holds an appointment slot for 5 minutes during checkout.
   * Relies on MongoDB partial unique index on { doctorId, startAt } for conflict prevention.
   */
  static async holdSlot(userId: string, input: HoldSlotInput): Promise<IAppointment> {
    const doctor = await Doctor.findById(input.doctorId);
    if (!doctor || !doctor.isActive) {
      throw AppError.notFound("Doctor not found or currently inactive");
    }

    const patient = await Patient.findOne({ userId });
    if (!patient) {
      throw AppError.notFound("Patient profile not found. Please complete profile registration.");
    }

    const startAt = new Date(input.startAt);
    if (startAt.getTime() <= Date.now()) {
      throw AppError.badRequest("Cannot hold an appointment slot in the past");
    }

    await this.validateSlotAvailability(doctor._id.toString(), startAt);

    const slotDurationMs = (doctor.slotDurationMin || 30) * 60 * 1000;
    const endAt = new Date(startAt.getTime() + slotDurationMs);
    const holdExpiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    try {
      const appointment = await Appointment.create({
        patientId: patient._id,
        doctorId: doctor._id,
        type: input.type,
        packageId: input.packageId || null,
        startAt,
        endAt,
        status: AppointmentStatus.HELD,
        source: AppointmentSource.ONLINE,
        holdExpiresAt,
        createdBy: new mongoose.Types.ObjectId(userId),
      });

      // Invalidate slot cache for this doctor
      await SlotService.invalidateDoctorSlots(doctor._id.toString());

      return appointment;
    } catch (error: unknown) {
      // MongoDB duplicate key error code E11000 indicates slot conflict
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        throw AppError.conflict(
          "This slot has already been reserved or booked by another patient. Please choose another slot."
        );
      }
      throw error;
    }
  }

  /**
   * Confirms an online booking after Razorpay payment signature verification.
   */
  static async confirmOnlineBooking(
    userId: string,
    input: ConfirmOnlineBookingInput
  ): Promise<IAppointment> {
    const appointment = await Appointment.findById(input.appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment reservation not found");
    }

    // 1. Authorize caller ownership
    const patient = await Patient.findOne({ userId });
    const isOwner =
      (patient && appointment.patientId.equals(patient._id)) ||
      (appointment.createdBy && appointment.createdBy.toString() === userId);
    if (!isOwner) {
      throw AppError.forbidden("You are not authorized to confirm this appointment");
    }

    // If already booked with this payment, return success idempotently
    if (appointment.status === AppointmentStatus.BOOKED) {
      const existingPayment = await Payment.findOne({
        appointmentId: appointment._id,
        $or: [
          { razorpayPaymentId: input.razorpayPaymentId },
          { razorpayOrderId: input.razorpayOrderId },
        ],
        status: PaymentStatus.COMPLETED,
      });
      if (existingPayment) {
        return appointment;
      }
    }

    if (appointment.status !== AppointmentStatus.HELD) {
      throw AppError.badRequest(
        `Cannot confirm booking for appointment with status ${appointment.status}`
      );
    }

    if (appointment.holdExpiresAt && appointment.holdExpiresAt.getTime() < Date.now()) {
      appointment.status = AppointmentStatus.CANCELLED;
      appointment.cancellationReason = "Slot hold expired after 5 minutes";
      await appointment.save();
      await SlotService.invalidateDoctorSlots(appointment.doctorId.toString());
      throw AppError.badRequest("Slot hold has expired. Please select a slot again.");
    }

    // Determine expected fee
    let feeInInr = 0;
    if (appointment.packageId) {
      const pkg = await Package.findById(appointment.packageId);
      feeInInr = pkg ? pkg.price : 0;
    } else {
      const doctor = await Doctor.findById(appointment.doctorId);
      feeInInr = doctor ? doctor.consultationFee : 0;
    }

    // Find PENDING Payment for input.razorpayOrderId
    const pendingPayment = await Payment.findOne({
      razorpayOrderId: input.razorpayOrderId,
      status: PaymentStatus.PENDING,
    });

    if (pendingPayment) {
      if (!pendingPayment.appointmentId || !pendingPayment.appointmentId.equals(appointment._id)) {
        throw AppError.badRequest("Payment order does not belong to this appointment");
      }
      if (pendingPayment.amount !== feeInInr) {
        throw AppError.badRequest("Payment amount does not match appointment fee");
      }
    }

    // Reject input.razorpayPaymentId if it is already used by another payment
    const existingWithPaymentId = await Payment.findOne({
      razorpayPaymentId: input.razorpayPaymentId,
      ...(pendingPayment ? { _id: { $ne: pendingPayment._id } } : {}),
    });
    if (existingWithPaymentId) {
      throw AppError.conflict("Payment ID has already been used");
    }

    // Verify payment signature
    const isValid = PaymentGatewayService.verifyPaymentSignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature
    );

    if (!isValid) {
      throw AppError.badRequest("Invalid payment signature verification failed");
    }

    // Update existing PENDING payment row to COMPLETED instead of creating a second row
    let paymentDoc: IPayment;
    if (pendingPayment) {
      pendingPayment.status = PaymentStatus.COMPLETED;
      pendingPayment.razorpayPaymentId = input.razorpayPaymentId;
      pendingPayment.razorpaySignature = input.razorpaySignature;
      await pendingPayment.save();
      paymentDoc = pendingPayment;
    } else {
      paymentDoc = await Payment.create({
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        amount: feeInInr,
        currency: "INR",
        provider: PaymentProviderType.RAZORPAY,
        status: PaymentStatus.COMPLETED,
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpaySignature: input.razorpaySignature,
      });
    }

    // Conditionally update only a HELD appointment to BOOKED and clear holdExpiresAt
    const updatedAppointment = await Appointment.findOneAndUpdate(
      { _id: appointment._id, status: AppointmentStatus.HELD },
      { $set: { status: AppointmentStatus.BOOKED, holdExpiresAt: null } },
      { new: true }
    );

    if (!updatedAppointment) {
      const current = await Appointment.findById(appointment._id);
      if (current && current.status === AppointmentStatus.BOOKED) {
        return current;
      }
      throw AppError.badRequest("Failed to transition appointment to BOOKED");
    }

    await InvoiceService.createInvoiceForAppointment(
      updatedAppointment._id.toString(),
      paymentDoc._id.toString()
    );

    await SlotService.invalidateDoctorSlots(updatedAppointment.doctorId.toString());

    return updatedAppointment;
  }

  /**
   * Walk-in booking executed by Receptionist or Admin
   */
  static async createWalkinBooking(
    staffUserId: string,
    input: WalkinBookingInput
  ): Promise<IAppointment> {
    const doctor = await Doctor.findById(input.doctorId);
    if (!doctor || !doctor.isActive) {
      throw AppError.notFound("Doctor not found or currently inactive");
    }

    const patient = await Patient.findById(input.patientId);
    if (!patient) {
      throw AppError.notFound("Patient record not found");
    }

    const startAt = new Date(input.startAt);
    await this.validateSlotAvailability(doctor._id.toString(), startAt);

    // Derive walk-in fee from Doctor or Package
    let expectedFee = 0;
    if (input.packageId) {
      const pkg = await Package.findById(input.packageId);
      if (!pkg) {
        throw AppError.notFound("Package not found");
      }
      expectedFee = pkg.price;
    } else {
      expectedFee = doctor.consultationFee;
    }

    if (input.amountPaid !== expectedFee) {
      throw AppError.badRequest(
        `Amount paid (${input.amountPaid}) does not match required fee (${expectedFee})`
      );
    }

    const slotDurationMs = (doctor.slotDurationMin || 30) * 60 * 1000;
    const endAt = new Date(startAt.getTime() + slotDurationMs);

    try {
      const appointment = await Appointment.create({
        patientId: patient._id,
        doctorId: doctor._id,
        type: input.type,
        packageId: input.packageId || null,
        startAt,
        endAt,
        status: AppointmentStatus.BOOKED,
        source: AppointmentSource.WALKIN,
        holdExpiresAt: null,
        createdBy: new mongoose.Types.ObjectId(staffUserId),
      });

      // Record offline payment with dedicated provider value
      let provider: PaymentProviderType;
      if (input.paymentMethod === "CASH") {
        provider = PaymentProviderType.CASH;
      } else if (input.paymentMethod === "UPI") {
        provider = PaymentProviderType.UPI;
      } else if (input.paymentMethod === "CARD") {
        provider = PaymentProviderType.CARD;
      } else {
        provider = PaymentProviderType.OFFLINE;
      }

      const payment = await Payment.create({
        appointmentId: appointment._id,
        patientId: patient._id,
        amount: input.amountPaid,
        currency: "INR",
        provider,
        status: PaymentStatus.COMPLETED,
        metadata: { method: input.paymentMethod, collectedBy: staffUserId },
      });

      await InvoiceService.createInvoiceForAppointment(
        appointment._id.toString(),
        payment._id.toString()
      );

      await SlotService.invalidateDoctorSlots(doctor._id.toString());

      return appointment;
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        throw AppError.conflict("This slot has already been booked by another patient.");
      }
      throw error;
    }
  }

  /**
   * Enforces strict state transitions according to lifecycle state machine
   */
  static async transitionStatus(
    appointmentId: string,
    newStatus: AppointmentStatus,
    reason?: string
  ): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment not found");
    }

    const allowedNext = ALLOWED_TRANSITIONS[appointment.status] || [];
    if (!allowedNext.includes(newStatus)) {
      throw AppError.badRequest(
        `Invalid appointment status transition from '${appointment.status}' to '${newStatus}'. Allowed: [${allowedNext.join(", ")}]`
      );
    }

    appointment.status = newStatus;
    if (newStatus === AppointmentStatus.CANCELLED) {
      appointment.cancellationReason = reason || "Cancelled by hospital staff";
      appointment.cancelledAt = new Date();
    }

    await appointment.save();
    await SlotService.invalidateDoctorSlots(appointment.doctorId.toString());

    return appointment;
  }

  /**
   * Confirms a held appointment as pay-at-counter booking
   */
  static async confirmPayAtCounter(appointmentId: string, userId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment reservation not found");
    }

    const patient = await Patient.findOne({ userId });
    const isOwner =
      (patient && appointment.patientId.equals(patient._id)) ||
      (appointment.createdBy && appointment.createdBy.toString() === userId);
    if (!isOwner) {
      throw AppError.forbidden("You are not authorized to confirm this appointment");
    }

    if (appointment.status === AppointmentStatus.BOOKED) {
      return appointment;
    }

    if (appointment.status !== AppointmentStatus.HELD) {
      throw AppError.badRequest(
        `Cannot confirm booking for appointment with status ${appointment.status}`
      );
    }

    const updated = await Appointment.findOneAndUpdate(
      {
        _id: appointment._id,
        status: AppointmentStatus.HELD,
        $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gte: new Date() } }],
      },
      { $set: { status: AppointmentStatus.BOOKED, holdExpiresAt: null } },
      { new: true }
    );

    if (!updated) {
      throw AppError.badRequest("Failed to confirm appointment");
    }

    await InvoiceService.createInvoiceForAppointment(updated._id.toString());
    await SlotService.invalidateDoctorSlots(updated.doctorId.toString());

    return updated;
  }

  /**
   * Cancels an appointment and automatically initiates tiered refund
   */
  static async cancelAppointment(
    appointmentId: string,
    requestingUserId: string,
    reason: string
  ): Promise<{
    appointment: IAppointment;
    refundAmount: number;
    refundPercentage: number;
  }> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment not found");
    }

    // Authorize caller before cancellation effects
    const user = await User.findById(requestingUserId);
    if (!user) {
      throw AppError.unauthorized("Requesting user not found");
    }

    if (user.role === UserRole.PATIENT) {
      const patient = await Patient.findOne({ userId: user._id });
      if (!patient || !appointment.patientId.equals(patient._id)) {
        throw AppError.forbidden("You are not authorized to cancel this appointment");
      }
    } else if (user.role === UserRole.DOCTOR) {
      const doctor = await Doctor.findOne({ userId: user._id });
      if (!doctor || !appointment.doctorId.equals(doctor._id)) {
        throw AppError.forbidden("You are not authorized to cancel this appointment");
      }
    } else if (user.role !== UserRole.RECEPTIONIST && user.role !== UserRole.ADMIN) {
      throw AppError.forbidden("Unauthorized role for cancelling appointments");
    }

    if (
      appointment.status === AppointmentStatus.COMPLETED ||
      appointment.status === AppointmentStatus.CANCELLED
    ) {
      throw AppError.badRequest(
        `Cannot cancel an appointment that is already ${appointment.status.toLowerCase()}`
      );
    }

    const now = new Date();
    const refundFraction = this.calculateRefundPercentage(appointment.startAt, now);
    let refundAmount = 0;

    // Check if there was an associated payment
    const payment = await Payment.findOne({
      appointmentId: appointment._id,
      status: PaymentStatus.COMPLETED,
    });

    if (payment && refundFraction > 0) {
      refundAmount = Math.round(payment.amount * refundFraction);
      if (payment.razorpayPaymentId) {
        const refundResult = await PaymentGatewayService.processRefund(
          payment.razorpayPaymentId,
          refundAmount,
          { appointmentId: appointment._id.toString(), reason }
        );
        payment.status =
          refundAmount === payment.amount ? PaymentStatus.REFUNDED : PaymentStatus.COMPLETED;
        payment.refundAmount = refundAmount;
        payment.refundId = refundResult.id;
        payment.refundReason = reason;
        payment.refundedAt = now;
        await payment.save();
      }
    }

    appointment.status = AppointmentStatus.CANCELLED;
    appointment.cancellationReason = reason;
    appointment.cancelledAt = now;
    await appointment.save();

    await SlotService.invalidateDoctorSlots(appointment.doctorId.toString());

    // Notify any active patient on waitlist
    const dateStr = appointment.startAt.toISOString().slice(0, 10);
    const nextWaitlistEntry = await Waitlist.findOne({
      doctorId: appointment.doctorId,
      date: dateStr,
      status: "ACTIVE",
    }).sort({ createdAt: 1 });

    if (nextWaitlistEntry) {
      nextWaitlistEntry.status = "NOTIFIED";
      nextWaitlistEntry.notifiedAt = now;
      await nextWaitlistEntry.save();
    }

    return {
      appointment,
      refundAmount,
      refundPercentage: refundFraction * 100,
    };
  }

  /**
   * Reschedules an existing booked appointment to a new slot
   */
  static async rescheduleAppointment(
    appointmentId: string,
    newStartAtStr: string,
    userId: string,
    reason?: string
  ): Promise<{ oldAppointment: IAppointment; newAppointment: IAppointment }> {
    const oldAppointment = await Appointment.findById(appointmentId);
    if (!oldAppointment) {
      throw AppError.notFound("Appointment not found");
    }

    // Authorize caller before rescheduling
    const user = await User.findById(userId);
    if (!user) {
      throw AppError.unauthorized("Requesting user not found");
    }

    if (user.role === UserRole.PATIENT) {
      const patient = await Patient.findOne({ userId: user._id });
      if (!patient || !oldAppointment.patientId.equals(patient._id)) {
        throw AppError.forbidden("You are not authorized to reschedule this appointment");
      }
    } else if (user.role === UserRole.DOCTOR) {
      const doctor = await Doctor.findOne({ userId: user._id });
      if (!doctor || !oldAppointment.doctorId.equals(doctor._id)) {
        throw AppError.forbidden("You are not authorized to reschedule this appointment");
      }
    } else if (user.role !== UserRole.RECEPTIONIST && user.role !== UserRole.ADMIN) {
      throw AppError.forbidden("Unauthorized role for rescheduling appointments");
    }

    if (oldAppointment.status !== AppointmentStatus.BOOKED) {
      throw AppError.badRequest("Only confirmed BOOKED appointments can be rescheduled");
    }

    const doctor = await Doctor.findById(oldAppointment.doctorId);
    if (!doctor) throw AppError.notFound("Doctor not found");

    const newStartAt = new Date(newStartAtStr);
    if (newStartAt.getTime() <= Date.now()) {
      throw AppError.badRequest("New appointment slot must be in the future");
    }

    await this.validateSlotAvailability(doctor._id.toString(), newStartAt);

    const slotDurationMs = (doctor.slotDurationMin || 30) * 60 * 1000;
    const newEndAt = new Date(newStartAt.getTime() + slotDurationMs);

    try {
      // 1. Create the new appointment slot
      const newAppointment = await Appointment.create({
        patientId: oldAppointment.patientId,
        doctorId: oldAppointment.doctorId,
        type: oldAppointment.type,
        packageId: oldAppointment.packageId,
        startAt: newStartAt,
        endAt: newEndAt,
        status: AppointmentStatus.BOOKED,
        source: oldAppointment.source,
        parentAppointmentId: oldAppointment._id,
        createdBy: new mongoose.Types.ObjectId(userId),
      });

      // 2. Mark old appointment as RESCHEDULED
      oldAppointment.status = AppointmentStatus.RESCHEDULED;
      oldAppointment.rescheduledToAppointmentId = newAppointment._id;
      oldAppointment.cancellationReason = reason || "Rescheduled by patient";
      await oldAppointment.save();

      // 3. Link payment to the new appointment
      await Payment.updateOne(
        { appointmentId: oldAppointment._id },
        { appointmentId: newAppointment._id }
      );

      await SlotService.invalidateDoctorSlots(doctor._id.toString());

      return { oldAppointment, newAppointment };
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        throw AppError.conflict("The selected new slot is already booked. Please choose another.");
      }
      throw error;
    }
  }

  /**
   * Fetches paginated appointments with filters
   */
  static async getAppointments(params: {
    patientId?: string;
    doctorId?: string;
    status?: AppointmentStatus;
    date?: string; // YYYY-MM-DD
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (params.patientId) filter.patientId = params.patientId;
    if (params.doctorId) filter.doctorId = params.doctorId;
    if (params.status) filter.status = params.status;

    if (params.date) {
      const startOfDay = new Date(`${params.date}T00:00:00.000Z`);
      const endOfDay = new Date(`${params.date}T23:59:59.999Z`);
      filter.startAt = { $gte: startOfDay, $lte: endOfDay };
    }

    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ startAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("doctorId", "userId departmentId specialization consultationFee")
        .populate("patientId", "userId bloodGroup gender")
        .populate("packageId", "name price"),
      Appointment.countDocuments(filter),
    ]);

    return {
      appointments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

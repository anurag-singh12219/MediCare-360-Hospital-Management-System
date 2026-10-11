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
import {
  AppointmentStatus,
  AppointmentSource,
  PaymentStatus,
  PaymentProviderType,
  HoldSlotInput,
  ConfirmOnlineBookingInput,
  WalkinBookingInput,
} from "@medicare360/shared";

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
    _userId: string,
    input: ConfirmOnlineBookingInput
  ): Promise<IAppointment> {
    const appointment = await Appointment.findById(input.appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment reservation not found");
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

    // Verify payment signature
    const isValid = PaymentGatewayService.verifyPaymentSignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature
    );

    if (!isValid) {
      throw AppError.badRequest("Invalid payment signature verification failed");
    }

    // Determine amount
    let feeInInr = 0;
    if (appointment.packageId) {
      const pkg = await Package.findById(appointment.packageId);
      feeInInr = pkg ? pkg.price : 0;
    } else {
      const doctor = await Doctor.findById(appointment.doctorId);
      feeInInr = doctor ? doctor.consultationFee : 0;
    }

    // Record or update Payment
    const payment = await Payment.create({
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

    // Atomically transition to BOOKED
    appointment.status = AppointmentStatus.BOOKED;
    appointment.holdExpiresAt = null;
    await appointment.save();

    await InvoiceService.createInvoiceForAppointment(
      appointment._id.toString(),
      payment._id.toString()
    );

    await SlotService.invalidateDoctorSlots(appointment.doctorId.toString());

    return appointment;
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

      // Record cash or UPI payment
      const payment = await Payment.create({
        appointmentId: appointment._id,
        patientId: patient._id,
        amount: input.amountPaid,
        currency: "INR",
        provider:
          input.paymentMethod === "CASH" ? PaymentProviderType.CASH : PaymentProviderType.RAZORPAY,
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
   * Cancels an appointment and automatically initiates tiered refund
   */
  static async cancelAppointment(
    appointmentId: string,
    _requestingUserId: string,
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

    if (oldAppointment.status !== AppointmentStatus.BOOKED) {
      throw AppError.badRequest("Only confirmed BOOKED appointments can be rescheduled");
    }

    const doctor = await Doctor.findById(oldAppointment.doctorId);
    if (!doctor) throw AppError.notFound("Doctor not found");

    const newStartAt = new Date(newStartAtStr);
    if (newStartAt.getTime() <= Date.now()) {
      throw AppError.badRequest("New appointment slot must be in the future");
    }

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

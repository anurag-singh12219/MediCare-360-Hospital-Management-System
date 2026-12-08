import { Request, Response, NextFunction } from "express";
import { PaymentService } from "./payment.service.js";
import { Payment } from "./payment.model.js";
import { Patient } from "../patients/patient.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { UserRole } from "@medicare360/shared";

export class PaymentController {
  static async createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const order = await PaymentService.createOrder(req.body);
      res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  static async verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const appointment = await PaymentService.verifyPayment(req.user.userId, req.body);
      res.status(200).json({
        success: true,
        data: { appointment },
      });
    } catch (error) {
      next(error);
    }
  }

  static async handleWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const signature = req.headers["x-razorpay-signature"] as string;
      if (!signature) {
        throw AppError.badRequest("Missing x-razorpay-signature header");
      }

      const reqWithRawBody = req as Request & { rawBody?: Buffer };
      const payloadRaw = reqWithRawBody.rawBody
        ? reqWithRawBody.rawBody.toString("utf8")
        : JSON.stringify(req.body);
      const result = await PaymentService.handleWebhook(payloadRaw, signature, req.body);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getPaymentHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();

      const filter: Record<string, unknown> = {};
      if (req.user.role === UserRole.PATIENT) {
        const patient = await Patient.findOne({ userId: req.user.userId });
        if (!patient) throw AppError.notFound("Patient record not found");
        filter.patientId = patient._id;
      } else if (req.user.role === UserRole.DOCTOR) {
        const doctor = await Doctor.findOne({ userId: req.user.userId });
        if (!doctor) throw AppError.notFound("Doctor profile not found");
        const appointments = await Appointment.find({ doctorId: doctor._id }, "_id");
        filter.appointmentId = { $in: appointments.map((a) => a._id) };
      } else if (
        req.user.role !== UserRole.ADMIN &&
        req.user.role !== UserRole.RECEPTIONIST
      ) {
        throw AppError.forbidden("Access denied to payment history");
      }

      const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
      const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "20", 10)));
      const skip = (page - 1) * limit;

      const [payments, total] = await Promise.all([
        Payment.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate("appointmentId", "startAt endAt status type")
          .populate("patientId", "userId bloodGroup gender"),
        Payment.countDocuments(filter),
      ]);

      res.status(200).json({
        success: true,
        data: { payments },
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async reconcile(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await PaymentService.reconcileStalePayments();
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

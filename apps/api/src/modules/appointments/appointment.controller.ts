import { Request, Response, NextFunction } from "express";
import { AppointmentService } from "./appointment.service.js";
import { Appointment } from "./appointment.model.js";
import { Patient } from "../patients/patient.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { UserRole } from "@medicare360/shared";

export class AppointmentController {
  static async holdSlot(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const appointment = await AppointmentService.holdSlot(req.user.userId, req.body);
      res.status(201).json({
        success: true,
        data: { appointment },
      });
    } catch (error) {
      next(error);
    }
  }

  static async confirmOnlineBooking(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const appointment = await AppointmentService.confirmOnlineBooking(req.user.userId, req.body);
      res.status(200).json({
        success: true,
        data: { appointment },
      });
    } catch (error) {
      next(error);
    }
  }

  static async createWalkin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const appointment = await AppointmentService.createWalkinBooking(req.user.userId, req.body);
      res.status(201).json({
        success: true,
        data: { appointment },
      });
    } catch (error) {
      next(error);
    }
  }

  static async transitionStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, reason } = req.body;
      if (!status) throw AppError.badRequest("New status is required");
      const appointment = await AppointmentService.transitionStatus(
        req.params.id as string,
        status,
        reason
      );
      res.status(200).json({
        success: true,
        data: { appointment },
      });
    } catch (error) {
      next(error);
    }
  }

  static async cancelAppointment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const reason = req.body.reason || "Cancelled by user";
      const result = await AppointmentService.cancelAppointment(
        req.params.id as string,
        req.user.userId,
        reason
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async rescheduleAppointment(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const { newStartAt, reason } = req.body;
      if (!newStartAt) throw AppError.badRequest("newStartAt date is required");
      const result = await AppointmentService.rescheduleAppointment(
        req.params.id as string,
        newStartAt,
        req.user.userId,
        reason
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getAppointments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();

      let patientId = req.query.patientId as string | undefined;
      let doctorId = req.query.doctorId as string | undefined;

      // Scoping based on role:
      if (req.user.role === UserRole.PATIENT) {
        const patient = await Patient.findOne({ userId: req.user.userId });
        if (!patient) throw AppError.notFound("Patient profile not found");
        patientId = patient._id.toString();
      } else if (req.user.role === UserRole.DOCTOR) {
        const doctor = await Doctor.findOne({ userId: req.user.userId });
        if (!doctor) throw AppError.notFound("Doctor profile not found");
        doctorId = doctor._id.toString();
      }

      const result = await AppointmentService.getAppointments({
        patientId,
        doctorId,
        status: req.query.status as never,
        date: req.query.date as string | undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : undefined,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
      });

      res.status(200).json({
        success: true,
        data: { appointments: result.appointments },
        meta: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const appointment = await Appointment.findById(req.params.id)
        .populate("doctorId", "userId departmentId specialization consultationFee")
        .populate("patientId", "userId bloodGroup gender")
        .populate("packageId", "name price");

      if (!appointment) throw AppError.notFound("Appointment not found");

      // Role authorization check:
      if (req.user.role === UserRole.PATIENT) {
        const patient = await Patient.findOne({ userId: req.user.userId });
        if (!patient || appointment.patientId._id.toString() !== patient._id.toString()) {
          throw AppError.forbidden("Access denied: You can only view your own appointments");
        }
      }

      res.status(200).json({
        success: true,
        data: { appointment },
      });
    } catch (error) {
      next(error);
    }
  }
}

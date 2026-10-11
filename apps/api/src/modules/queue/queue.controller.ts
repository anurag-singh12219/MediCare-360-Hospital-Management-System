import { Request, Response, NextFunction } from "express";
import { QueueService } from "./queue.service.js";
import { AppError } from "../../common/errors/AppError.js";

export class QueueController {
  static async checkIn(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const { appointmentId } = req.body;
      const ticket = await QueueService.checkIn(appointmentId, req.user.userId);
      res.status(201).json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  static async callNext(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const { doctorId } = req.body;
      const ticket = await QueueService.callNext(doctorId, req.user.userId);
      res.json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  static async startConsultation(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const ticket = await QueueService.startConsultation(req.params.id as string, req.user.userId);
      res.json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  static async finishConsultation(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const ticket = await QueueService.finishConsultation(
        req.params.id as string,
        req.user.userId
      );
      res.json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  static async skipTicket(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const ticket = await QueueService.skipTicket(req.params.id as string, req.user.userId);
      res.json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  static async recallTicket(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const ticket = await QueueService.recallTicket(req.params.id as string, req.user.userId);
      res.json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  static async getDoctorQueueBoard(req: Request, res: Response, next: NextFunction) {
    try {
      const doctorId = req.params.doctorId as string;
      const date = req.query.date as string | undefined;
      const board = await QueueService.getDoctorQueueBoard(doctorId, date);
      res.json({ success: true, data: board });
    } catch (error) {
      next(error);
    }
  }

  static async getLiveQueueStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const appointmentId = req.params.appointmentId as string;
      const status = await QueueService.getLiveQueueStatus(appointmentId);
      res.json({ success: true, data: status });
    } catch (error) {
      next(error);
    }
  }

  static async getDepartmentQueueBoard(req: Request, res: Response, next: NextFunction) {
    try {
      const departmentId = req.params.departmentId as string;
      const date = req.query.date as string | undefined;
      const board = await QueueService.getDepartmentQueueBoard(departmentId, date);
      res.json({ success: true, data: board });
    } catch (error) {
      next(error);
    }
  }
}

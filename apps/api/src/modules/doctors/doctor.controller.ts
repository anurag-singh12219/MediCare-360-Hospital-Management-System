import { Request, Response, NextFunction } from "express";
import { DoctorService } from "./doctor.service.js";
import { SlotService } from "../availability/slot.service.js";
import { AppError } from "../../common/errors/AppError.js";

export class DoctorController {
  static async getDoctors(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await DoctorService.getDoctors(req.query as never);
      res.status(200).json({
        success: true,
        data: {
          doctors: result.doctors,
        },
        meta: {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getDoctorById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const doctor = await DoctorService.getDoctorById(req.params.id as string);
      res.status(200).json({
        success: true,
        data: { doctor },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getDoctorSlots(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const date = req.query.date as string;
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw AppError.badRequest("Query parameter 'date' in format YYYY-MM-DD is required");
      }

      const slots = await SlotService.getDoctorSlots(req.params.id as string, date);
      res.status(200).json({
        success: true,
        data: {
          doctorId: req.params.id,
          date,
          slots,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateDoctorProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const doctor = await DoctorService.updateDoctorProfile(req.params.id as string, req.body);
      res.status(200).json({
        success: true,
        data: { doctor },
      });
    } catch (error) {
      next(error);
    }
  }

  static async createDoctor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const doctor = await DoctorService.createDoctor(req.body);
      res.status(201).json({
        success: true,
        data: { doctor },
      });
    } catch (error) {
      next(error);
    }
  }
}

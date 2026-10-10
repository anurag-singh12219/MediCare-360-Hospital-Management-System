import { Request, Response, NextFunction } from "express";
import { AvailabilityRule } from "./availabilityRule.model.js";
import { Leave } from "./leave.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { SlotService } from "./slot.service.js";
import { AppError } from "../../common/errors/AppError.js";
import { getIstDayRangeUtc } from "@medicare360/shared";

export class AvailabilityController {
  static async getRules(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rules = await AvailabilityRule.find({ doctorId: req.params.id }).sort({
        weekday: 1,
        startTime: 1,
      });
      res.status(200).json({
        success: true,
        data: { rules },
      });
    } catch (error) {
      next(error);
    }
  }

  static async setRules(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const doctorId = req.params.id as string;
      const { rules, slotDurationMin } = req.body;

      const doctor = await Doctor.findById(doctorId);
      if (!doctor) throw AppError.notFound("Doctor not found");

      if (slotDurationMin) {
        doctor.slotDurationMin = slotDurationMin;
        await doctor.save();
      }

      // Replace existing rules
      await AvailabilityRule.deleteMany({ doctorId });
      const createdRules = await AvailabilityRule.insertMany(
        rules.map((r: { weekday: number; startTime: string; endTime: string; mode?: string }) => ({
          doctorId,
          weekday: r.weekday,
          startTime: r.startTime,
          endTime: r.endTime,
          mode: r.mode || "IN_PERSON",
        }))
      );

      // Invalidate cache
      await SlotService.invalidateDoctorSlots(doctorId);

      res.status(200).json({
        success: true,
        data: { rules: createdRules },
      });
    } catch (error) {
      next(error);
    }
  }

  static async addLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const doctorId = req.params.id as string;
      const { fromDate, toDate, reason } = req.body;

      const doctor = await Doctor.findById(doctorId);
      if (!doctor) throw AppError.notFound("Doctor not found");

      // fromDate and toDate represent full calendar days in Asia/Kolkata
      const { startUtc } = getIstDayRangeUtc(fromDate);
      const { endUtc } = getIstDayRangeUtc(toDate);

      if (endUtc < startUtc) {
        throw AppError.badRequest("toDate must be on or after fromDate");
      }

      const leave = await Leave.create({
        doctorId,
        fromDate: startUtc,
        toDate: endUtc,
        reason,
      });

      // Invalidate slots cache
      await SlotService.invalidateDoctorSlots(doctorId);

      res.status(201).json({
        success: true,
        data: { leave },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getLeaves(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const leaves = await Leave.find({ doctorId: req.params.id }).sort({ fromDate: 1 });
      res.status(200).json({
        success: true,
        data: { leaves },
      });
    } catch (error) {
      next(error);
    }
  }
}

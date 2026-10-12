import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { SystemSettingsModel } from "./settings.model.js";
import { AuditService } from "../audit/audit.service.js";

const UpdateSettingsSchema = z
  .object({
    clinicName: z.string().min(1).max(100).optional(),
    clinicAddress: z.string().min(1).max(300).optional(),
    emergencyPhone: z.string().min(1).max(30).optional(),
    defaultSlotDurationMin: z.number().int().min(5).max(120).optional(),
    gstPercentage: z.number().min(0).max(100).optional(),
    cancellationRefundCutoffHours: z.number().min(0).max(168).optional(),
  })
  .strict();

export class SettingsController {
  static async getSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let settings = await SystemSettingsModel.findOne();
      if (!settings) {
        settings = await SystemSettingsModel.create({});
      }
      res.status(200).json({
        success: true,
        data: { settings },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = UpdateSettingsSchema.parse(req.body);
      let settings = await SystemSettingsModel.findOne();
      if (!settings) {
        settings = new SystemSettingsModel({});
      }

      const prev = settings.toObject();
      Object.assign(settings, parsed);
      await settings.save();

      await AuditService.log({
        actorId: req.user?.userId || null,
        actorEmail: req.user?.email || null,
        role: req.user?.role || null,
        action: "SYSTEM_SETTINGS_UPDATED",
        resourceType: "SETTINGS",
        diff: { prev, updated: parsed },
      });

      res.status(200).json({
        success: true,
        data: { settings },
      });
    } catch (error) {
      next(error);
    }
  }
}

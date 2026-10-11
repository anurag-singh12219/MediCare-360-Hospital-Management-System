import { Request, Response, NextFunction } from "express";
import { SystemSettingsModel } from "./settings.model.js";
import { AuditService } from "../audit/audit.service.js";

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
      let settings = await SystemSettingsModel.findOne();
      if (!settings) {
        settings = new SystemSettingsModel({});
      }

      const prev = settings.toObject();
      Object.assign(settings, req.body);
      await settings.save();

      await AuditService.log({
        actorId: req.user?.userId || null,
        actorEmail: req.user?.email || null,
        role: req.user?.role || null,
        action: "SYSTEM_SETTINGS_UPDATED",
        resourceType: "SETTINGS",
        diff: { prev, updated: req.body },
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

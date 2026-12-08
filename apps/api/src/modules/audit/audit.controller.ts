import { Request, Response, NextFunction } from "express";
import { AuditLog } from "./audit.model.js";
import { escapeRegex } from "../clinical/clinical.service.js";

export class AuditController {
  static async getAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = {};

      if (req.query.action) {
        filter.action = { $regex: escapeRegex((req.query.action as string).trim()), $options: "i" };
      }
      if (req.query.resourceType) {
        filter.resourceType = req.query.resourceType;
      }
      if (req.query.actorEmail) {
        filter.actorEmail = {
          $regex: escapeRegex((req.query.actorEmail as string).trim()),
          $options: "i",
        };
      }
      if (req.query.fromDate || req.query.toDate) {
        const atFilter: Record<string, Date> = {};
        if (req.query.fromDate) {
          atFilter.$gte = new Date(req.query.fromDate as string);
        }
        if (req.query.toDate) {
          atFilter.$lte = new Date(req.query.toDate as string);
        }
        filter.at = atFilter;
      }

      const [logs, total] = await Promise.all([
        AuditLog.find(filter).sort({ at: -1 }).skip(skip).limit(limit),
        AuditLog.countDocuments(filter),
      ]);

      res.status(200).json({
        success: true,
        data: { logs },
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
}

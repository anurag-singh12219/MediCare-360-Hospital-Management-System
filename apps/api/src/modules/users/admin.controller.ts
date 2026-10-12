import { Request, Response, NextFunction } from "express";
import { User } from "./user.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";
import { escapeRegex } from "../clinical/clinical.service.js";

export class AdminUserController {
  static async getUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = {};

      if (req.query.role) {
        filter.role = req.query.role;
      }
      if (req.query.status) {
        filter.status = req.query.status;
      }
      if (req.query.search) {
        const sanitized = escapeRegex((req.query.search as string).trim());
        const searchRegex = { $regex: sanitized, $options: "i" };
        filter.$or = [{ fullName: searchRegex }, { email: searchRegex }, { phone: searchRegex }];
      }

      const [users, total] = await Promise.all([
        User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        User.countDocuments(filter),
      ]);

      res.status(200).json({
        success: true,
        data: { users },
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

  static async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.params.id as string;
      const { status } = req.body;

      if (!["ACTIVE", "SUSPENDED"].includes(status)) {
        throw AppError.badRequest("Status must be ACTIVE or SUSPENDED");
      }

      if (req.user?.userId === userId && status === "SUSPENDED") {
        throw AppError.badRequest("Cannot suspend your own account");
      }

      const user = await User.findById(userId);
      if (!user) {
        throw AppError.notFound("User not found");
      }

      const prevStatus = user.status;
      user.status = status;
      await user.save();

      await AuditService.log({
        actorId: req.user?.userId || null,
        actorEmail: req.user?.email || null,
        role: req.user?.role || null,
        action: "USER_STATUS_UPDATED",
        resourceType: "USER",
        resourceId: user._id.toString(),
        diff: {
          email: user.email,
          from: prevStatus,
          to: status,
        },
      });

      res.status(200).json({
        success: true,
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }
}

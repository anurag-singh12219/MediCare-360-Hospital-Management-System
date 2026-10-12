import { Request, Response, NextFunction } from "express";
import { NotificationService } from "./notification.service.js";
import { AppError } from "../../common/errors/AppError.js";

export class NotificationController {
  static async listNotifications(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const rawPage = parseInt(req.query.page as string, 10);
      const rawLimit = parseInt(req.query.limit as string, 10);
      const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
      const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 20;

      const result = await NotificationService.getNotifications(req.user.userId, page, limit);
      res.json({
        success: true,
        data: result.notifications,
        meta: {
          page,
          limit,
          total: result.total,
          totalPages: Math.ceil(result.total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getUnreadCount(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const count = await NotificationService.getUnreadCount(req.user.userId);
      res.json({ success: true, data: { unreadCount: count } });
    } catch (error) {
      next(error);
    }
  }

  static async markAsRead(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const notification = await NotificationService.markAsRead(
        req.params.id as string,
        req.user.userId
      );
      res.json({ success: true, data: notification });
    } catch (error) {
      next(error);
    }
  }

  static async markAllAsRead(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const modifiedCount = await NotificationService.markAllAsRead(req.user.userId);
      res.json({ success: true, data: { modifiedCount } });
    } catch (error) {
      next(error);
    }
  }

  static async getPreferences(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const preferences = await NotificationService.getPreferences(req.user.userId);
      res.json({ success: true, data: preferences });
    } catch (error) {
      next(error);
    }
  }

  static async updatePreferences(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const preferences = await NotificationService.updatePreferences(req.user.userId, req.body);
      res.json({ success: true, data: preferences });
    } catch (error) {
      next(error);
    }
  }
}

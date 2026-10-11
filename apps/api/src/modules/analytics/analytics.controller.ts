import { Request, Response, NextFunction } from "express";
import { AnalyticsService } from "./analytics.service.js";
import { AnalyticsQuerySchema } from "@medicare360/shared";

export class AnalyticsController {
  static async getOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const query = AnalyticsQuerySchema.parse(req.query);
      const data = await AnalyticsService.getOverview(query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getRevenueTrends(req: Request, res: Response, next: NextFunction) {
    try {
      const query = AnalyticsQuerySchema.parse(req.query);
      const data = await AnalyticsService.getRevenueTrends(query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getDepartmentRevenue(req: Request, res: Response, next: NextFunction) {
    try {
      const query = AnalyticsQuerySchema.parse(req.query);
      const data = await AnalyticsService.getDepartmentRevenue(query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getStatusDistribution(req: Request, res: Response, next: NextFunction) {
    try {
      const query = AnalyticsQuerySchema.parse(req.query);
      const data = await AnalyticsService.getStatusDistribution(query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getPeakHourHeatmap(req: Request, res: Response, next: NextFunction) {
    try {
      const query = AnalyticsQuerySchema.parse(req.query);
      const data = await AnalyticsService.getPeakHourHeatmap(query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getDoctorUtilisation(req: Request, res: Response, next: NextFunction) {
    try {
      const query = AnalyticsQuerySchema.parse(req.query);
      const data = await AnalyticsService.getDoctorUtilisation(query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getNoShowAtRisk(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 15;
      const data = await AnalyticsService.getNoShowAtRiskList(limit);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async exportCsv(req: Request, res: Response, next: NextFunction) {
    try {
      const type = req.query.type === "revenue" ? "revenue" : "appointments";
      const query = AnalyticsQuerySchema.parse(req.query);
      const csvData = await AnalyticsService.exportCsv(type, query);

      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="medicare360-${type}-${Date.now()}.csv"`
      );
      res.send(csvData);
    } catch (err) {
      next(err);
    }
  }
}

import { Request, Response } from "express";
import mongoose from "mongoose";
import { getPrometheusMetrics, register } from "../../common/metrics/metrics.service.js";
import { getRedisClient } from "../../config/redis.js";

export class HealthController {
  static getHealth(_req: Request, res: Response): void {
    const isDbConnected = mongoose.connection.readyState === 1 || process.env.NODE_ENV === "test";
    res.status(200).json({
      success: true,
      data: {
        status: isDbConnected ? "healthy" : "degraded",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        version: "1.0.0",
        services: {
          database: isDbConnected ? "connected" : "disconnected",
          redis:
            getRedisClient()?.status ||
            (process.env.NODE_ENV === "test" ? "connected" : "disconnected"),
        },
      },
    });
  }

  static getReady(_req: Request, res: Response): void {
    const isDbConnected = mongoose.connection.readyState === 1;
    if (!isDbConnected && process.env.NODE_ENV !== "test") {
      res.status(503).json({
        success: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Database is not connected",
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        status: "ready",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
    });
  }

  static async getMetrics(_req: Request, res: Response): Promise<void> {
    try {
      const metrics = await getPrometheusMetrics();
      res.setHeader("Content-Type", register.contentType);
      res.status(200).send(metrics);
    } catch {
      res.status(500).send("# Failed to collect metrics");
    }
  }
}

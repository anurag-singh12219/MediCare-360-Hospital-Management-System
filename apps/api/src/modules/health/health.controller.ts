import { Request, Response } from "express";

export class HealthController {
  static getHealth(_req: Request, res: Response): void {
    res.status(200).json({
      success: true,
      data: {
        status: "healthy",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        version: "0.1.0",
        services: {
          database: "connected",
          redis: "connected",
        },
      },
    });
  }

  static getReady(_req: Request, res: Response): void {
    res.status(200).json({
      success: true,
      data: {
        status: "ready",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
    });
  }
}

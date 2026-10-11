import { Request, Response, NextFunction } from "express";
import { BedService } from "./bed.service.js";
import { AppError } from "../../common/errors/AppError.js";

export class BedController {
  static async getBeds(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ward = req.query.ward as string | undefined;
      const beds = await BedService.getBeds(ward);
      res.status(200).json({
        success: true,
        data: { beds },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const bed = await BedService.updateBedStatus(
        req.params.id as string,
        req.body,
        req.user.userId
      );
      res.status(200).json({
        success: true,
        data: { bed },
      });
    } catch (error) {
      next(error);
    }
  }
}

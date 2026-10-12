import { Request, Response, NextFunction } from "express";
import { BedService } from "./bed.service.js";
import { AppError } from "../../common/errors/AppError.js";
import {
  AdmitPatientSchema,
  TransferBedSchema,
  DischargePatientSchema,
  UpdateBedStatusSchema,
} from "@medicare360/shared";
import { DischargePdfService } from "./discharge.pdf.service.js";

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

  static async getOccupancyStats(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await BedService.getOccupancyStats();
      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  static async admit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const input = AdmitPatientSchema.parse(req.body);
      const result = await BedService.admitPatient(input, req.user.userId);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async transfer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const input = TransferBedSchema.parse(req.body);
      const result = await BedService.transferPatient(input, req.user.userId);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async discharge(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const input = DischargePatientSchema.parse(req.body);
      const result = await BedService.dischargePatient(input, req.user.userId);
      res.status(200).json({
        success: true,
        data: {
          bed: result.bed,
          admission: result.admission,
          invoice: result.invoice,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async markCleaned(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const bed = await BedService.markBedCleaned(req.params.id as string, req.user.userId);
      res.status(200).json({
        success: true,
        data: { bed },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const input = UpdateBedStatusSchema.parse(req.body);
      const bed = await BedService.updateBedStatus(req.params.id as string, input, req.user.userId);
      res.status(200).json({
        success: true,
        data: { bed },
      });
    } catch (error) {
      next(error);
    }
  }

  static async downloadDischargeSummary(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const admission = await BedService.getAdmissionById(req.params.id as string);
      const pdfBuffer = await DischargePdfService.generateDischargeSummaryPdfBuffer(admission);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=discharge-summary-${admission._id}.pdf`
      );
      res.status(200).send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  }
}

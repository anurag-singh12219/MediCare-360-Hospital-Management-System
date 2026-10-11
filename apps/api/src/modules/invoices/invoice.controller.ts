import { Request, Response, NextFunction } from "express";
import { InvoiceService } from "./invoice.service.js";
import { Patient } from "../patients/patient.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { UserRole, InvoiceQuery } from "@medicare360/shared";

export class InvoiceController {
  /**
   * Helper to verify invoice ownership for patient users.
   */
  private static async verifyInvoiceAccess(req: Request, invoicePatientId: string) {
    if (!req.user) {
      throw AppError.unauthorized("Authentication required");
    }

    if (req.user.role === UserRole.ADMIN || req.user.role === UserRole.RECEPTIONIST) {
      return;
    }

    if (req.user.role === UserRole.PATIENT) {
      const patient = await Patient.findOne({ userId: req.user.userId });
      if (!patient || patient._id.toString() !== invoicePatientId.toString()) {
        throw AppError.forbidden("You do not have permission to view or download this invoice");
      }
      return;
    }

    throw AppError.forbidden("Access restricted");
  }

  /**
   * GET /api/v1/invoices/:id
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const invoice = await InvoiceService.getById(req.params.id as string);
      await InvoiceController.verifyInvoiceAccess(req, invoice.patientId.toString());

      res.status(200).json({
        success: true,
        data: { invoice },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/invoices/:id/pdf
   */
  static async downloadPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const invoice = await InvoiceService.getById(req.params.id as string);
      await InvoiceController.verifyInvoiceAccess(req, invoice.patientId.toString());

      const { buffer, filename } = await InvoiceService.getPdfBuffer(req.params.id as string);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Length", buffer.length);
      res.status(200).end(buffer);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/invoices/my
   */
  static async getMyInvoices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized("Authentication required");

      const patient = await Patient.findOne({ userId: req.user.userId });
      if (!patient) {
        res.status(200).json({
          success: true,
          data: { invoices: [] },
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        });
        return;
      }

      const result = await InvoiceService.queryInvoices(
        req.query as unknown as InvoiceQuery,
        patient._id.toString()
      );

      res.status(200).json({
        success: true,
        data: { invoices: result.invoices },
        meta: {
          page: result.page,
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/invoices
   */
  static async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await InvoiceService.queryInvoices(req.query as unknown as InvoiceQuery);

      res.status(200).json({
        success: true,
        data: { invoices: result.invoices },
        meta: {
          page: result.page,
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/verify/invoice/:invoiceNumber
   * Public QR code verification route
   */
  static async verifyInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const verification = await InvoiceService.verifyInvoice(req.params.invoiceNumber as string);

      res.status(200).json({
        success: true,
        data: verification,
      });
    } catch (error) {
      next(error);
    }
  }
}

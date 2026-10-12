import { Request, Response, NextFunction } from "express";
import { EncounterService } from "./encounter.service.js";
import { PrescriptionService } from "./prescription.service.js";
import { PrescriptionPdfService } from "./prescription.pdf.service.js";
import { RecordService } from "./record.service.js";
import { ConsentService } from "./consent.service.js";
import { Doctor } from "../doctors/doctor.model.js";
import { AppError } from "../../common/errors/AppError.js";

export class ClinicalController {
  // Encounters
  static async startEncounter(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const { appointmentId } = req.body;
      const encounter = await EncounterService.startEncounter(appointmentId, req.user.userId, {
        ip: req.ip,
        userAgent: req.headers["user-agent"],
      });
      res.status(201).json({ success: true, data: encounter });
    } catch (error) {
      next(error);
    }
  }

  static async saveEncounter(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const encounter = await EncounterService.saveEncounter(
        req.params.id as string,
        req.user.userId,
        req.body,
        {
          ip: req.ip,
          userAgent: req.headers["user-agent"],
        }
      );
      res.json({ success: true, data: encounter });
    } catch (error) {
      next(error);
    }
  }

  static async getEncounter(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const encounter = await EncounterService.getEncounter(req.params.id as string, {
        id: req.user.userId,
        role: req.user.role,
      });
      res.json({ success: true, data: encounter });
    } catch (error) {
      next(error);
    }
  }

  // Prescriptions
  static async createPrescription(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const prescription = await PrescriptionService.createPrescription(req.user.userId, req.body, {
        ip: req.ip,
        userAgent: req.headers["user-agent"],
      });
      res.status(201).json({ success: true, data: prescription });
    } catch (error) {
      next(error);
    }
  }

  static async getPrescription(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const prescription = await PrescriptionService.getPrescriptionById(req.params.id as string, {
        id: req.user.userId,
        role: req.user.role,
      });
      res.json({ success: true, data: prescription });
    } catch (error) {
      next(error);
    }
  }

  static async downloadPrescriptionPdf(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const prescription = await PrescriptionService.getPrescriptionById(req.params.id as string, {
        id: req.user.userId,
        role: req.user.role,
      });

      const pdfBuffer = await PrescriptionPdfService.generatePrescriptionPdfBuffer(prescription);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="prescription-${prescription._id}.pdf"`
      );
      res.setHeader("Content-Length", pdfBuffer.length);
      res.send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  }

  static async verifyPrescription(req: Request, res: Response, next: NextFunction) {
    try {
      const hash = req.params.hash as string;
      const result = await PrescriptionService.verifyPrescription(hash);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // Medical Records & Timeline
  static async createRecord(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const record = await RecordService.createRecord(
        { id: req.user.userId, role: req.user.role },
        req.body,
        {
          ip: req.ip,
          userAgent: req.headers["user-agent"],
        }
      );
      res.status(201).json({ success: true, data: record });
    } catch (error) {
      next(error);
    }
  }

  static async getPatientTimeline(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const patientId = req.params.id as string;
      const result = await RecordService.getPatientTimeline(
        patientId,
        { id: req.user.userId, role: req.user.role },
        {
          ip: req.ip,
          userAgent: req.headers["user-agent"],
        }
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // Consent Management
  static async createConsent(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const consent = await ConsentService.createConsent(req.user.userId, req.body, {
        ip: req.ip,
        userAgent: req.headers["user-agent"],
      });
      res.status(201).json({ success: true, data: consent });
    } catch (error) {
      next(error);
    }
  }

  static async revokeConsent(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const consent = await ConsentService.revokeConsent(req.user.userId, req.params.id as string, {
        ip: req.ip,
        userAgent: req.headers["user-agent"],
      });
      res.json({ success: true, data: consent });
    } catch (error) {
      next(error);
    }
  }

  static async getPatientConsents(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const consents = await ConsentService.getPatientConsents(req.user.userId);
      res.json({ success: true, data: consents });
    } catch (error) {
      next(error);
    }
  }

  static async viewConsentCode(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw AppError.unauthorized();
      const code = req.query.code as string;
      if (!code) {
        throw AppError.badRequest("Access code query parameter is required");
      }
      const doctor = await Doctor.findOne({ userId: req.user.userId });
      if (!doctor) {
        throw AppError.forbidden("Doctor profile not found");
      }
      const consent = await ConsentService.validateAccessCode(code, {
        actorId: req.user.userId,
        role: req.user.role,
        doctorId: doctor._id.toString(),
        ip: req.ip,
        userAgent: req.headers["user-agent"],
      });
      res.json({ success: true, data: consent });
    } catch (error) {
      next(error);
    }
  }
}

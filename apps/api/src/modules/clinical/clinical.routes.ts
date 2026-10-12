import { Router, Request, Response, NextFunction } from "express";
import { ClinicalService } from "./clinical.service.js";
import { ClinicalController } from "./clinical.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  StartEncounterSchema,
  SaveEncounterSchema,
  CreatePrescriptionSchema,
  CreateRecordSchema,
  CreateConsentSchema,
  UserRole,
} from "@medicare360/shared";
import { AppError } from "../../common/errors/AppError.js";

const router: Router = Router();

// ----------------------------------------------------
// Clinical Catalog & Interaction Checker
// ----------------------------------------------------
router.get("/medicines", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { search, drugClass, form, page, limit } = req.query;
    const result = await ClinicalService.searchMedicines({
      search: typeof search === "string" ? search : undefined,
      drugClass: typeof drugClass === "string" ? drugClass : undefined,
      form: typeof form === "string" ? form : undefined,
      page: page ? parseInt(page as string, 10) : undefined,
      limit: limit ? parseInt(limit as string, 10) : undefined,
    });

    res.status(200).json({
      success: true,
      data: {
        medicines: result.medicines,
      },
      meta: result.pagination,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/interactions/check", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { medicineIds } = req.body;
    if (!Array.isArray(medicineIds)) {
      throw AppError.badRequest("medicineIds must be an array of string IDs");
    }

    const result = await ClinicalService.checkInteractions(medicineIds);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// ----------------------------------------------------
// Encounters (Doctor workflow)
// ----------------------------------------------------
router.post(
  "/encounters/start",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  validate({ body: StartEncounterSchema }),
  ClinicalController.startEncounter
);

router.put(
  "/encounters/:id",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  validate({ body: SaveEncounterSchema }),
  ClinicalController.saveEncounter
);

router.get("/encounters/:id", requireAuth, ClinicalController.getEncounter);

// ----------------------------------------------------
// Prescriptions (Safety engine & digital signoff)
// ----------------------------------------------------
router.post(
  "/prescriptions",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  validate({ body: CreatePrescriptionSchema }),
  ClinicalController.createPrescription
);

router.get("/prescriptions/:id", requireAuth, ClinicalController.getPrescription);

router.get("/prescriptions/:id/pdf", requireAuth, ClinicalController.downloadPrescriptionPdf);

// ----------------------------------------------------
// Medical Records & Timeline
// ----------------------------------------------------
router.post(
  "/records",
  requireAuth,
  validate({ body: CreateRecordSchema }),
  ClinicalController.createRecord
);

router.get("/patients/:id/timeline", requireAuth, ClinicalController.getPatientTimeline);

// ----------------------------------------------------
// Consents (Patient DPDP-compliant data sharing)
// ----------------------------------------------------
router.post(
  "/consents",
  requireAuth,
  requireRole(UserRole.PATIENT),
  validate({ body: CreateConsentSchema }),
  ClinicalController.createConsent
);

router.post(
  "/consents/:id/revoke",
  requireAuth,
  requireRole(UserRole.PATIENT),
  ClinicalController.revokeConsent
);

router.get(
  "/consents",
  requireAuth,
  requireRole(UserRole.PATIENT),
  ClinicalController.getPatientConsents
);

router.get(
  "/consents/view",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  ClinicalController.viewConsentCode
);

export default router;

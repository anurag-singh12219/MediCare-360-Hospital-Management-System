import { Router } from "express";
import { BedController } from "./bed.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  UpdateBedStatusSchema,
  AdmitPatientSchema,
  TransferBedSchema,
  DischargePatientSchema,
  UserRole,
} from "@medicare360/shared";

const router: Router = Router();

router.get(
  "/",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR),
  BedController.getBeds
);

router.get(
  "/stats",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST),
  BedController.getOccupancyStats
);

router.post(
  "/admit",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR),
  validate({ body: AdmitPatientSchema }),
  BedController.admit
);

router.post(
  "/transfer",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST),
  validate({ body: TransferBedSchema }),
  BedController.transfer
);

router.post(
  "/discharge",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR),
  validate({ body: DischargePatientSchema }),
  BedController.discharge
);

router.patch(
  "/:id/clean",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST),
  BedController.markCleaned
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST),
  validate({ body: UpdateBedStatusSchema }),
  BedController.updateStatus
);

router.get(
  "/admissions/:id/discharge-summary",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR),
  BedController.downloadDischargeSummary
);

export default router;

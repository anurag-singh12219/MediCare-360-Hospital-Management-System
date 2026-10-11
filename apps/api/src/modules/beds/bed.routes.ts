import { Router } from "express";
import { BedController } from "./bed.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { UpdateBedStatusSchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

router.get(
  "/",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR),
  BedController.getBeds
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST),
  validate({ body: UpdateBedStatusSchema }),
  BedController.updateStatus
);

export default router;

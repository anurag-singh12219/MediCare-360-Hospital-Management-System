import { Router } from "express";
import { AuditController } from "./audit.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { AuditFilterQuerySchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

router.get(
  "/",
  requireAuth,
  requireRole(UserRole.ADMIN),
  validate({ query: AuditFilterQuerySchema }),
  AuditController.getAuditLogs
);

export default router;

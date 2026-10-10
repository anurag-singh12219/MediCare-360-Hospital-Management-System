import { Router } from "express";
import { AuthController } from "../auth/auth.controller.js";
import { validate } from "../../common/middleware/validate.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { CreateStaffInputSchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

router.post(
  "/staff",
  requireAuth,
  requireRole(UserRole.ADMIN),
  validate({ body: CreateStaffInputSchema }),
  AuthController.createStaffUser
);

export default router;

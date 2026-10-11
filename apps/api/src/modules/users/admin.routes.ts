import { Router } from "express";
import { AuthController } from "../auth/auth.controller.js";
import { AdminUserController } from "./admin.controller.js";
import { validate } from "../../common/middleware/validate.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { CreateStaffInputSchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

router.get("/", requireAuth, requireRole(UserRole.ADMIN), AdminUserController.getUsers);

router.post(
  "/staff",
  requireAuth,
  requireRole(UserRole.ADMIN),
  validate({ body: CreateStaffInputSchema }),
  AuthController.createStaffUser
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole(UserRole.ADMIN),
  AdminUserController.updateUserStatus
);

export default router;

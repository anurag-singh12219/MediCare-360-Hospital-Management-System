import { Router } from "express";
import { DepartmentController } from "./department.controller.js";
import { validate } from "../../common/middleware/validate.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import {
  CreateDepartmentInputSchema,
  UpdateDepartmentInputSchema,
  UserRole,
} from "@medicare360/shared";

const router: Router = Router();

router.get("/", DepartmentController.getAll);
router.get("/:id", DepartmentController.getById);
router.post(
  "/",
  requireAuth,
  requireRole(UserRole.ADMIN),
  validate({ body: CreateDepartmentInputSchema }),
  DepartmentController.create
);
router.put(
  "/:id",
  requireAuth,
  requireRole(UserRole.ADMIN),
  validate({ body: UpdateDepartmentInputSchema }),
  DepartmentController.update
);

export default router;

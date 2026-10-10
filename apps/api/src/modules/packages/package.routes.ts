import { Router } from "express";
import { PackageController } from "./package.controller.js";
import { validate } from "../../common/middleware/validate.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { CreatePackageInputSchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

router.get("/", PackageController.getAll);
router.get("/slug/:slug", PackageController.getBySlug);
router.get("/:id", PackageController.getById);

router.post(
  "/",
  requireAuth,
  requireRole(UserRole.ADMIN),
  validate({ body: CreatePackageInputSchema }),
  PackageController.create
);

router.put("/:id", requireAuth, requireRole(UserRole.ADMIN), PackageController.update);

export default router;

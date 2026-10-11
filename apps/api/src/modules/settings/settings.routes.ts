import { Router } from "express";
import { SettingsController } from "./settings.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { UserRole } from "@medicare360/shared";

const router: Router = Router();

router.get("/", SettingsController.getSettings);
router.put("/", requireAuth, requireRole(UserRole.ADMIN), SettingsController.updateSettings);

export default router;

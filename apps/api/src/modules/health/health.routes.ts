import { Router } from "express";
import { HealthController } from "./health.controller.js";

const router: Router = Router();

router.get("/health", HealthController.getHealth);
router.get("/ready", HealthController.getReady);
router.get("/metrics", HealthController.getMetrics);

export default router;

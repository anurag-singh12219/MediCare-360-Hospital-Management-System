import { Router } from "express";
import { TriageController } from "./triage.controller.js";
import { triageRateLimiter } from "../../common/middleware/rateLimit.js";

const router: Router = Router();

router.post("/assess", triageRateLimiter, TriageController.assess);

export const triageRouter: Router = router;

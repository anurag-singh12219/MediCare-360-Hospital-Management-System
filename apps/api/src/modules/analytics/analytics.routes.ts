import { Router } from "express";
import { AnalyticsController } from "./analytics.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { UserRole } from "@medicare360/shared";

const router: Router = Router();

// Guard all analytics routes for ADMIN only
router.use(requireAuth, requireRole(UserRole.ADMIN));

router.get("/overview", AnalyticsController.getOverview);
router.get("/revenue-trends", AnalyticsController.getRevenueTrends);
router.get("/department-revenue", AnalyticsController.getDepartmentRevenue);
router.get("/status-distribution", AnalyticsController.getStatusDistribution);
router.get("/peak-hours", AnalyticsController.getPeakHourHeatmap);
router.get("/doctor-utilisation", AnalyticsController.getDoctorUtilisation);
router.get("/no-show-risk", AnalyticsController.getNoShowAtRisk);
router.get("/export", AnalyticsController.exportCsv);

export const analyticsRouter: Router = router;

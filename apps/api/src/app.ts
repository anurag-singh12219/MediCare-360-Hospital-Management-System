import express, { Express, Router } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env, parseCorsOrigins } from "./config/env.js";
import { correlationIdMiddleware } from "./common/middleware/correlationId.js";
import { errorHandler } from "./common/middleware/errorHandler.js";
import healthRoutes from "./modules/health/health.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import adminUserRoutes from "./modules/users/admin.routes.js";
import departmentRoutes from "./modules/departments/department.routes.js";
import doctorRoutes from "./modules/doctors/doctor.routes.js";
import packageRoutes from "./modules/packages/package.routes.js";
import clinicalRoutes from "./modules/clinical/clinical.routes.js";
import appointmentRoutes from "./modules/appointments/appointment.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import waitlistRoutes from "./modules/waitlist/waitlist.routes.js";
import { invoiceRouter } from "./modules/invoices/invoice.routes.js";
import { InvoiceController } from "./modules/invoices/invoice.controller.js";
import { ClinicalController } from "./modules/clinical/clinical.controller.js";
import queueRoutes from "./modules/queue/queue.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import auditRoutes from "./modules/audit/audit.routes.js";
import bedRoutes from "./modules/beds/bed.routes.js";
import settingsRoutes from "./modules/settings/settings.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { triageRouter } from "./modules/triage/triage.routes.js";
import { swaggerRouter } from "./config/swagger.js";
import { generalApiRateLimiter } from "./common/middleware/rateLimit.js";
import { metricsMiddleware } from "./common/metrics/metrics.service.js";
import { AppError } from "./common/errors/AppError.js";

export function createApp(): Express {
  const app = express();

  // Trust reverse proxy headers (Render, Railway, Nginx) for rate limiting and secure cookies
  app.set("trust proxy", 1);

  // Security & utility middleware
  app.use(helmet());
  app.use(
    cors({
      origin: parseCorsOrigins(env.CORS_ORIGIN),
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(
    express.json({
      limit: "10mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(correlationIdMiddleware);
  app.use(metricsMiddleware);

  // Root service info & health endpoints
  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      service: "MediCare 360 API",
      health: "/health",
      docs: "/api/docs",
    });
  });
  app.use("/", healthRoutes);
  app.use("/api", swaggerRouter);

  // Base API v1 router
  const apiV1Router: Router = express.Router();
  apiV1Router.use(generalApiRateLimiter);
  apiV1Router.use("/", healthRoutes);
  apiV1Router.use("/auth", authRoutes);
  apiV1Router.use("/admin/users", adminUserRoutes);
  apiV1Router.use("/departments", departmentRoutes);
  apiV1Router.use("/doctors", doctorRoutes);
  apiV1Router.use("/packages", packageRoutes);
  apiV1Router.use("/clinical", clinicalRoutes);
  apiV1Router.use("/patients", clinicalRoutes);
  apiV1Router.use("/appointments", appointmentRoutes);
  apiV1Router.use("/payments", paymentRoutes);
  apiV1Router.use("/waitlist", waitlistRoutes);
  apiV1Router.use("/invoices", invoiceRouter);
  apiV1Router.use("/queue", queueRoutes);
  apiV1Router.use("/notifications", notificationRoutes);
  apiV1Router.use("/audit", auditRoutes);
  apiV1Router.use("/beds", bedRoutes);
  apiV1Router.use("/settings", settingsRoutes);
  apiV1Router.use("/analytics", analyticsRouter);
  apiV1Router.use("/triage", triageRouter);
  apiV1Router.get("/verify/invoice/:invoiceNumber", InvoiceController.verifyInvoice);
  apiV1Router.get("/verify/prescription/:hash", ClinicalController.verifyPrescription);

  // Mount API v1
  app.use("/api/v1", apiV1Router);

  // 404 Handler for undefined routes
  app.use((req, _res, next) => {
    next(AppError.notFound(`Cannot ${req.method} ${req.path}`));
  });

  // Central Error Handler
  app.use(errorHandler);

  return app;
}

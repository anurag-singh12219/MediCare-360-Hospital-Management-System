import express, { Express, Router } from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { correlationIdMiddleware } from "./common/middleware/correlationId.js";
import { errorHandler } from "./common/middleware/errorHandler.js";
import healthRoutes from "./modules/health/health.routes.js";
import { AppError } from "./common/errors/AppError.js";

export function createApp(): Express {
  const app = express();

  // Security & utility middleware
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(correlationIdMiddleware);

  // Root health endpoints
  app.use("/", healthRoutes);

  // Base API v1 router
  const apiV1Router: Router = express.Router();
  apiV1Router.use("/", healthRoutes);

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

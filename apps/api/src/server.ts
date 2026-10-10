import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { Server } from "node:http";

const app = createApp();

const server: Server = app.listen(env.PORT, () => {
  logger.info(`MediCare 360 API running on port ${env.PORT} in ${env.NODE_ENV} mode`);
  logger.info(`Health check available at: http://localhost:${env.PORT}/health`);
});

function gracefulShutdown(signal: string): void {
  logger.info(`${signal} signal received: closing HTTP server gracefully`);
  server.close(() => {
    logger.info("HTTP server closed cleanly");
    process.exit(0);
  });

  // Force shutdown after timeout
  setTimeout(() => {
    logger.error("Could not close connections in time, forcefully shutting down");
    process.exit(1);
  }, 10000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

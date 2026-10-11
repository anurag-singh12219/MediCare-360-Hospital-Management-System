import http, { Server } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { initSocketServer } from "./sockets/socket.server.js";

const app = createApp();
const httpServer = http.createServer(app);
initSocketServer(httpServer);

let server: Server;

async function bootstrap(): Promise<void> {
  await connectDatabase();

  server = httpServer.listen(env.PORT, () => {
    logger.info(`MediCare 360 API running on port ${env.PORT} in ${env.NODE_ENV} mode`);
    logger.info(`Health check available at: http://localhost:${env.PORT}/health`);
    logger.info(`OpenAPI docs available at: http://localhost:${env.PORT}/api/docs`);
    logger.info(`Socket.IO real-time server mounted on port ${env.PORT}`);
  });
}

async function gracefulShutdown(signal: string): Promise<void> {
  logger.info(`${signal} signal received: closing HTTP server gracefully`);
  if (server) {
    server.close(async () => {
      logger.info("HTTP server closed cleanly");
      await disconnectDatabase();
      process.exit(0);
    });
  } else {
    await disconnectDatabase();
    process.exit(0);
  }

  // Force shutdown after timeout
  setTimeout(() => {
    logger.error("Could not close connections in time, forcefully shutting down");
    process.exit(1);
  }, 10000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

bootstrap().catch((err) => {
  logger.error({ err }, "Fatal startup error");
  process.exit(1);
});

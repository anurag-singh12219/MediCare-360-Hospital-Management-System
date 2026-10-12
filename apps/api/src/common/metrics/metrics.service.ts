import client from "prom-client";
import { Request, Response, NextFunction } from "express";

// Initialize Prometheus registry
export const register = new client.Registry();

// Add default process & NodeJS metrics
client.collectDefaultMetrics({
  register,
  prefix: "medicare360_",
});

// Custom HTTP Metrics
export const httpRequestCounter = new client.Counter({
  name: "medicare360_http_requests_total",
  help: "Total number of HTTP requests processed by MediCare 360 API",
  labelNames: ["method", "route", "status_code"],
  registers: [register],
});

export const httpRequestDurationHistogram = new client.Histogram({
  name: "medicare360_http_request_duration_seconds",
  help: "HTTP request latency in seconds across MediCare 360 API endpoints",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

export const activeWebSocketConnectionsGauge = new client.Gauge({
  name: "medicare360_active_websocket_connections",
  help: "Number of active real-time WebSocket connections (queue boards, teleconsult, live beds)",
  registers: [register],
});

export const appointmentsBookedCounter = new client.Counter({
  name: "medicare360_appointments_booked_total",
  help: "Total appointments successfully booked (online or walk-in)",
  labelNames: ["type", "department"],
  registers: [register],
});

/**
 * Express middleware to automatically track request count and latency
 */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Avoid tracking the metrics endpoint itself
  if (req.path === "/metrics") {
    return next();
  }

  const start = process.hrtime();

  res.on("finish", () => {
    const diff = process.hrtime(start);
    const durationSeconds = diff[0] + diff[1] / 1e9;

    // Normalize route pattern to avoid high cardinality
    const route = req.baseUrl || req.route?.path || req.path || "unknown";
    const statusCode = res.statusCode.toString();
    const method = req.method;

    httpRequestCounter.inc({ method, route, status_code: statusCode });
    httpRequestDurationHistogram.observe(
      { method, route, status_code: statusCode },
      durationSeconds
    );
  });

  next();
}

/**
 * Export metrics string for Prometheus scraping
 */
export async function getPrometheusMetrics(): Promise<string> {
  return register.metrics();
}

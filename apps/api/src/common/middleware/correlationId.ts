import { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";

export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const existingId = req.headers["x-request-id"] as string | undefined;
  const requestId = existingId || crypto.randomUUID();

  req.headers["x-request-id"] = requestId;
  res.setHeader("X-Request-Id", requestId);

  next();
}

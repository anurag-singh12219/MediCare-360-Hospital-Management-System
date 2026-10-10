import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors/AppError.js";
import { logger } from "../../config/logger.js";
import { env } from "../../config/env.js";

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (req.headers["x-request-id"] as string) || "unknown";

  if (err instanceof AppError) {
    logger.warn({ err, requestId, path: req.path }, `Operational error: ${err.message}`);
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    logger.warn({ err, requestId, path: req.path }, "Validation error");
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request payload",
        details: err.errors,
      },
    });
    return;
  }

  // Malformed JSON body
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON in request body",
      },
    });
    return;
  }

  // Unhandled / programmer error
  logger.error({ err, requestId, path: req.path }, `Unhandled exception: ${err.message}`);

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: env.NODE_ENV === "production" ? "An internal server error occurred" : err.message,
      ...(env.NODE_ENV !== "production" && { stack: err.stack }),
    },
  });
}

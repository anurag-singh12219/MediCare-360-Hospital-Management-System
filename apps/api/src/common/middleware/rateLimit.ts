import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";

const isTestOrLoadTest = () => env.NODE_ENV === "test" || process.env.LOAD_TEST === "true";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isTestOrLoadTest() ? 100000 : 10,
  skip: isTestOrLoadTest,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Too many authentication attempts. Please try again after 15 minutes.",
    },
  },
});

export const triageRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isTestOrLoadTest() ? 100000 : 30,
  skip: isTestOrLoadTest,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Too many triage assessments requested. Please try again shortly.",
    },
  },
});

export const bookingRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isTestOrLoadTest() ? 100000 : 60,
  skip: isTestOrLoadTest,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Booking attempt limit exceeded. Please try again after a few minutes.",
    },
  },
});

export const paymentRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isTestOrLoadTest() ? 100000 : 60,
  skip: isTestOrLoadTest,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Payment transaction rate limit exceeded. Please try again shortly.",
    },
  },
});

export const generalApiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isTestOrLoadTest() ? 100000 : 600,
  skip: isTestOrLoadTest,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Overall API rate limit exceeded. Please back off.",
    },
  },
});

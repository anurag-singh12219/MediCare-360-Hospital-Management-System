import { Router } from "express";
import { PaymentController } from "./payment.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { paymentRateLimiter } from "../../common/middleware/rateLimit.js";
import {
  CreatePaymentOrderInputSchema,
  VerifyPaymentInputSchema,
  UserRole,
} from "@medicare360/shared";

const router: Router = Router();

router.post(
  "/create-order",
  paymentRateLimiter,
  requireAuth,
  validate({ body: CreatePaymentOrderInputSchema }),
  PaymentController.createOrder
);

router.post(
  "/verify",
  paymentRateLimiter,
  requireAuth,
  validate({ body: VerifyPaymentInputSchema }),
  PaymentController.verifyPayment
);

router.post("/webhook", PaymentController.handleWebhook);

router.post("/reconcile", requireAuth, requireRole(UserRole.ADMIN), PaymentController.reconcile);

router.get("/history", requireAuth, PaymentController.getPaymentHistory);

export default router;

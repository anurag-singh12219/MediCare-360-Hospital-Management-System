import { Router } from "express";
import { PaymentController } from "./payment.controller.js";
import { requireAuth } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { CreatePaymentOrderInputSchema, VerifyPaymentInputSchema } from "@medicare360/shared";

const router: Router = Router();

router.post(
  "/create-order",
  requireAuth,
  validate({ body: CreatePaymentOrderInputSchema }),
  PaymentController.createOrder
);

router.post(
  "/verify",
  requireAuth,
  validate({ body: VerifyPaymentInputSchema }),
  PaymentController.verifyPayment
);

router.post("/webhook", PaymentController.handleWebhook);

router.get("/history", requireAuth, PaymentController.getPaymentHistory);

export default router;

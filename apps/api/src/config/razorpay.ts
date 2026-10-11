import crypto from "crypto";
import Razorpay from "razorpay";
import { env } from "./env.js";
import { logger } from "./logger.js";

let razorpayClient: Razorpay | null = null;

if (!env.MOCK_PAYMENTS) {
  try {
    razorpayClient = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  } catch (err) {
    logger.warn({ err }, "Failed to initialize Razorpay SDK. Falling back to mock payments mode.");
  }
}

export interface RazorpayOrderResult {
  id: string;
  amount: number; // in paise
  currency: string;
  receipt: string;
}

export interface RazorpayRefundResult {
  id: string;
  amount: number;
  status: string;
}

export class PaymentGatewayService {
  /**
   * Creates an order with Razorpay (or mock in test/dev environment)
   * @param amountInInr Amount in INR (will be converted to paise: amount * 100)
   * @param receipt Receipt identifier
   */
  static async createOrder(amountInInr: number, receipt: string): Promise<RazorpayOrderResult> {
    const amountInPaise = Math.round(amountInInr * 100);

    if (env.MOCK_PAYMENTS || !razorpayClient) {
      const mockOrderId = `order_mock_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      return {
        id: mockOrderId,
        amount: amountInPaise,
        currency: "INR",
        receipt,
      };
    }

    const order = await razorpayClient.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt,
    });

    return {
      id: order.id,
      amount: order.amount as number,
      currency: order.currency,
      receipt: order.receipt as string,
    };
  }

  /**
   * Verifies the Razorpay payment HMAC-SHA256 signature
   */
  static verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
    if (env.MOCK_PAYMENTS && signature.startsWith("mock_signature")) {
      return true;
    }

    const expectedSignature = crypto
      .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    return crypto.timingSafeEqual(
      Buffer.from(expectedSignature, "utf-8"),
      Buffer.from(signature, "utf-8")
    );
  }

  /**
   * Verifies a Razorpay Webhook signature
   */
  static verifyWebhookSignature(payloadRaw: string, signature: string): boolean {
    if (env.MOCK_PAYMENTS && signature === "mock_webhook_signature") {
      return true;
    }

    const expectedSignature = crypto
      .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
      .update(payloadRaw)
      .digest("hex");

    return crypto.timingSafeEqual(
      Buffer.from(expectedSignature, "utf-8"),
      Buffer.from(signature, "utf-8")
    );
  }

  /**
   * Initiates a refund through Razorpay (or mock)
   */
  static async processRefund(
    paymentId: string,
    amountInInr: number,
    notes?: Record<string, string>
  ): Promise<RazorpayRefundResult> {
    const amountInPaise = Math.round(amountInInr * 100);

    if (env.MOCK_PAYMENTS || !razorpayClient) {
      return {
        id: `rfnd_mock_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
        amount: amountInPaise,
        status: "processed",
      };
    }

    const refund = await razorpayClient.payments.refund(paymentId, {
      amount: amountInPaise,
      notes,
    });

    return {
      id: refund.id,
      amount: refund.amount as number,
      status: refund.status,
    };
  }

  static async refundPayment(
    paymentId: string,
    amountInInr: number,
    notes?: Record<string, string>
  ): Promise<RazorpayRefundResult> {
    return this.processRefund(paymentId, amountInInr, notes);
  }
}

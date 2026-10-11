import { Payment } from "./payment.model.js";
import { PaymentStatus } from "@medicare360/shared";
import { logger } from "../../config/logger.js";

export class PaymentReconciliationService {
  /**
   * Scans and resolves payments stuck in PENDING status past their expiration window (15 minutes).
   */
  static async reconcileStalePayments(): Promise<{ reconciledCount: number }> {
    const cutoff = new Date(Date.now() - 15 * 60 * 1000); // 15 minutes ago

    const stalePayments = await Payment.find({
      status: PaymentStatus.PENDING,
      createdAt: { $lt: cutoff },
    });

    if (stalePayments.length === 0) {
      return { reconciledCount: 0 };
    }

    let count = 0;
    for (const payment of stalePayments) {
      // In production with real Razorpay, this would query payments.fetch(payment.gatewayOrderId)
      // If uncaptured and expired, mark as FAILED
      payment.status = PaymentStatus.FAILED;
      payment.metadata = {
        reconciledAt: new Date().toISOString(),
        reason: "Stale pending transaction auto-reconciled to FAILED after 15m timeout",
      };
      await payment.save();
      count++;
    }

    logger.info(`PaymentReconciliation: Reconciled ${count} stale pending payments.`);
    return { reconciledCount: count };
  }
}

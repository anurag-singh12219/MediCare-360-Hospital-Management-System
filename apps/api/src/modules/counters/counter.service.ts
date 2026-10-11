import { Counter } from "./counter.model.js";

export class CounterService {
  /**
   * Atomically increments and returns the next sequential number for the specified key.
   * Guarantees gap-free and duplicate-free numbers even under intense parallel operations.
   */
  static async getNextSequence(key: string): Promise<number> {
    const counter = await Counter.findOneAndUpdate(
      { _id: key },
      { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true }
    );
    return counter.seq;
  }

  /**
   * Generates a formatted, sequential, year-scoped invoice number.
   * Example: INV-2026-00001
   */
  static async getNextInvoiceNumber(year: number = new Date().getFullYear()): Promise<string> {
    const seq = await this.getNextSequence(`invoice_${year}`);
    return `INV-${year}-${String(seq).padStart(5, "0")}`;
  }
}

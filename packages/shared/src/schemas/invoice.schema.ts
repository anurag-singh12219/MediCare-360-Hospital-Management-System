import { z } from "zod";
import { InvoiceStatus } from "../enums/index.js";

export const InvoiceLineItemSchema = z.object({
  description: z.string().min(1, "Item description is required"),
  quantity: z.number().int().min(1, "Quantity must be at least 1").default(1),
  unitPrice: z.number().min(0, "Unit price cannot be negative"),
  amount: z.number().min(0, "Line item amount cannot be negative"),
});
export type InvoiceLineItem = z.infer<typeof InvoiceLineItemSchema>;

export const InvoiceSchema = z.object({
  id: z.string(),
  invoiceNumber: z.string(),
  patientId: z.string(),
  doctorId: z.string().optional().nullable(),
  appointmentId: z.string().optional().nullable(),
  lineItems: z.array(InvoiceLineItemSchema).min(1, "Invoice must contain at least one line item"),
  subtotal: z.number().min(0),
  taxRate: z.number().min(0).max(100).default(0), // Percentage, e.g. 18 for 18% GST
  taxAmount: z.number().min(0).default(0),
  discount: z.number().min(0).default(0),
  total: z.number().min(0),
  currency: z.literal("INR").default("INR"),
  status: z.enum([
    InvoiceStatus.DRAFT,
    InvoiceStatus.ISSUED,
    InvoiceStatus.PAID,
    InvoiceStatus.CANCELLED,
    InvoiceStatus.REFUNDED,
  ]),
  paymentId: z.string().optional().nullable(),
  issuedAt: z.union([z.string(), z.date()]),
  paidAt: z.union([z.string(), z.date()]).optional().nullable(),
  pdfPath: z.string().optional().nullable(),
});
export type InvoiceDto = z.infer<typeof InvoiceSchema>;

export const CreateInvoiceInputSchema = z.object({
  patientId: z.string(),
  doctorId: z.string().optional(),
  appointmentId: z.string().optional(),
  lineItems: z.array(InvoiceLineItemSchema).min(1),
  taxRate: z.number().min(0).max(100).default(0),
  discount: z.number().min(0).default(0),
  paymentId: z.string().optional(),
});
export type CreateInvoiceInput = z.infer<typeof CreateInvoiceInputSchema>;

export const InvoiceQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .default(20)
    .transform((val) => Math.min(val, 50)),
  patientId: z.string().optional(),
  doctorId: z.string().optional(),
  status: z
    .enum([
      InvoiceStatus.DRAFT,
      InvoiceStatus.ISSUED,
      InvoiceStatus.PAID,
      InvoiceStatus.CANCELLED,
      InvoiceStatus.REFUNDED,
    ])
    .optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});
export type InvoiceQuery = z.infer<typeof InvoiceQuerySchema>;

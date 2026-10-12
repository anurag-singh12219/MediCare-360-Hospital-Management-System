import mongoose from "mongoose";
import { Invoice, IInvoice, IInvoiceLineItem } from "./invoice.model.js";
import { CounterService } from "../counters/counter.service.js";
import { Appointment } from "../appointments/appointment.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Package } from "../packages/package.model.js";
import { Payment } from "../payments/payment.model.js";
import { InvoicePdfService } from "./invoice.pdf.service.js";
import { AppError } from "../../common/errors/AppError.js";
import {
  CreateInvoiceInput,
  InvoiceQuery,
  InvoiceStatus,
  PaymentStatus,
} from "@medicare360/shared";

export class InvoiceService {
  /**
   * Creates an invoice with atomic sequential numbering.
   */
  static async createInvoice(input: CreateInvoiceInput): Promise<IInvoice> {
    const invoiceNumber = await CounterService.getNextInvoiceNumber();

    const subtotal = input.lineItems.reduce((acc, item) => acc + item.amount, 0);
    const taxRate = input.taxRate || 0;
    const taxAmount = (subtotal * taxRate) / 100;
    const discount = input.discount || 0;
    const total = Math.max(0, subtotal + taxAmount - discount);

    const invoice = await Invoice.create({
      invoiceNumber,
      patientId: new mongoose.Types.ObjectId(input.patientId),
      doctorId: input.doctorId ? new mongoose.Types.ObjectId(input.doctorId) : null,
      appointmentId: input.appointmentId ? new mongoose.Types.ObjectId(input.appointmentId) : null,
      lineItems: input.lineItems,
      subtotal,
      taxRate,
      taxAmount,
      discount,
      total,
      currency: "INR",
      status: input.paymentId ? InvoiceStatus.PAID : InvoiceStatus.ISSUED,
      paymentId: input.paymentId ? new mongoose.Types.ObjectId(input.paymentId) : null,
      issuedAt: new Date(),
      paidAt: input.paymentId ? new Date() : null,
    });

    return invoice;
  }

  /**
   * Automatically creates an invoice when an appointment is booked and paid.
   */
  static async createInvoiceForAppointment(
    appointmentId: string,
    paymentId?: string
  ): Promise<IInvoice> {
    // Check if an invoice already exists for this appointment
    const existing = await Invoice.findOne({ appointmentId });
    if (existing) {
      if (paymentId && existing.status !== InvoiceStatus.PAID) {
        existing.status = InvoiceStatus.PAID;
        existing.paymentId = new mongoose.Types.ObjectId(paymentId);
        existing.paidAt = new Date();
        await existing.save();
      }
      return existing;
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment not found");
    }

    const lineItems: IInvoiceLineItem[] = [];
    let fee = 0;

    if (appointment.packageId) {
      const pkg = await Package.findById(appointment.packageId);
      fee = pkg ? pkg.price : 1500;
      lineItems.push({
        description: `Health Checkup Package: ${pkg ? pkg.name : "Comprehensive Care"}`,
        quantity: 1,
        unitPrice: fee,
        amount: fee,
      });
    } else {
      const doctor = await Doctor.findById(appointment.doctorId);
      fee = doctor ? doctor.consultationFee : 800;
      lineItems.push({
        description: `OPD Consultation Fee (${doctor ? doctor.specialization : "Specialist"})`,
        quantity: 1,
        unitPrice: fee,
        amount: fee,
      });
    }

    let isPaid = false;
    let paymentObjectId: mongoose.Types.ObjectId | null = null;
    if (paymentId) {
      const payment = await Payment.findById(paymentId);
      if (payment && payment.status === PaymentStatus.COMPLETED) {
        isPaid = true;
        paymentObjectId = payment._id as mongoose.Types.ObjectId;
      }
    }

    try {
      const invoiceNumber = await CounterService.getNextInvoiceNumber();
      const invoice = await Invoice.create({
        invoiceNumber,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        appointmentId: appointment._id,
        lineItems,
        subtotal: fee,
        taxRate: 0, // Healthcare consultations are exempt from GST under Indian Tax Laws
        taxAmount: 0,
        discount: 0,
        total: fee,
        currency: "INR",
        status: isPaid ? InvoiceStatus.PAID : InvoiceStatus.ISSUED,
        paymentId: paymentObjectId,
        issuedAt: new Date(),
        paidAt: isPaid ? new Date() : null,
      });

      return invoice;
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        const existing = await Invoice.findOne({ appointmentId: appointment._id });
        if (existing) {
          if (paymentId && existing.status !== InvoiceStatus.PAID) {
            existing.status = InvoiceStatus.PAID;
            existing.paymentId = new mongoose.Types.ObjectId(paymentId);
            existing.paidAt = new Date();
            await existing.save();
          }
          return existing;
        }
      }
      throw error;
    }
  }

  /**
   * Finds an invoice by ID with populated references.
   */
  static async getById(id: string): Promise<IInvoice> {
    const invoice = await Invoice.findById(id);
    if (!invoice) {
      throw AppError.notFound("Invoice not found");
    }
    return invoice;
  }

  /**
   * Generates the PDF buffer for an invoice.
   */
  static async getPdfBuffer(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const invoice = await this.getById(id);
    const buffer = await InvoicePdfService.generateInvoicePdfBuffer(invoice);
    return {
      buffer,
      filename: `${invoice.invoiceNumber}.pdf`,
    };
  }

  /**
   * Query invoices with pagination and filters.
   */
  static async queryInvoices(
    query: InvoiceQuery,
    scopedPatientId?: string
  ): Promise<{ invoices: IInvoice[]; total: number; page: number; totalPages: number }> {
    const filter: Record<string, unknown> = {};

    if (scopedPatientId) {
      filter.patientId = new mongoose.Types.ObjectId(scopedPatientId);
    } else if (query.patientId) {
      filter.patientId = new mongoose.Types.ObjectId(query.patientId);
    }

    if (query.doctorId) {
      filter.doctorId = new mongoose.Types.ObjectId(query.doctorId);
    }

    if (query.status) {
      filter.status = query.status;
    }

    if (query.startDate || query.endDate) {
      const dateFilter: Record<string, unknown> = {};
      if (query.startDate) dateFilter.$gte = new Date(query.startDate);
      if (query.endDate) dateFilter.$lte = new Date(query.endDate);
      filter.issuedAt = dateFilter;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [invoices, total] = await Promise.all([
      Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Invoice.countDocuments(filter),
    ]);

    return {
      invoices,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Public-safe verification information for QR code scans.
   */
  static async verifyInvoice(invoiceNumber: string) {
    const invoice = await Invoice.findOne({ invoiceNumber });
    if (!invoice) {
      throw AppError.notFound("Invoice not found or invalid QR verification code");
    }

    return {
      isValid: true,
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      status: invoice.status,
      total: invoice.total,
      currency: invoice.currency,
      hospital: "MediCare 360 Hospital & Healthcare",
    };
  }
}

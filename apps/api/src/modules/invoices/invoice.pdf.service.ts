import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { IInvoice } from "./invoice.model.js";
import { Patient } from "../patients/patient.model.js";
import { Doctor, IDoctor } from "../doctors/doctor.model.js";
import { IUser } from "../users/user.model.js";
import { env } from "../../config/env.js";

export class InvoicePdfService {
  /**
   * Generates a professional hospital receipt PDF buffer for the given invoice.
   */
  static async generateInvoicePdfBuffer(invoice: IInvoice): Promise<Buffer> {
    // 1. Fetch patient and doctor details
    const patient = await Patient.findById(invoice.patientId).populate<{ userId: IUser }>("userId");
    const patientUser = patient?.userId;

    let doctorUser: IUser | null = null;
    let doctorDetails: (IDoctor & { userId: IUser }) | null = null;
    if (invoice.doctorId) {
      doctorDetails = (await Doctor.findById(invoice.doctorId).populate<{ userId: IUser }>(
        "userId"
      )) as unknown as (IDoctor & { userId: IUser }) | null;
      doctorUser = doctorDetails?.userId || null;
    }

    // 2. Generate QR code for verification
    const verificationUrl = `${env.CORS_ORIGIN}/verify/invoice/${invoice.invoiceNumber}`;
    const qrCodeBuffer = await QRCode.toBuffer(verificationUrl, {
      margin: 1,
      width: 100,
      color: {
        dark: "#10b981", // Emerald branding
        light: "#ffffff",
      },
    });

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const buffers: Buffer[] = [];

      doc.on("data", (chunk: Buffer) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", (err: Error) => reject(err));

      // Header Branding
      doc
        .fillColor("#047857") // Deep emerald
        .fontSize(20)
        .font("Helvetica-Bold")
        .text("MediCare 360 Hospital & Healthcare", 40, 40)
        .fontSize(10)
        .font("Helvetica")
        .fillColor("#4b5563")
        .text("Plot 42, Health City, Sector 62, Gurugram, Haryana - 122001")
        .text("Phone: +91 124 456 7890 | Email: billing@medicare360.com | GSTIN: 07AAAAA0000A1Z5");

      doc.moveDown(0.5);
      doc.strokeColor("#e5e7eb").lineWidth(1).moveTo(40, doc.y).lineTo(555, doc.y).stroke();

      doc.moveDown(1);

      // Invoice Title & Status
      const invoiceTopY = doc.y;
      doc
        .fontSize(16)
        .font("Helvetica-Bold")
        .fillColor("#111827")
        .text("TAX INVOICE & RECEIPT", 40, invoiceTopY);

      doc
        .fontSize(11)
        .font("Helvetica-Bold")
        .fillColor(invoice.status === "PAID" ? "#059669" : "#d97706")
        .text(`[ STATUS: ${invoice.status} ]`, 400, invoiceTopY, { align: "right" });

      doc.moveDown(1.2);

      // Meta Info Grid
      const metaY = doc.y;
      doc
        .fontSize(10)
        .font("Helvetica-Bold")
        .fillColor("#374151")
        .text("INVOICE DETAILS", 40, metaY)
        .font("Helvetica")
        .fillColor("#4b5563")
        .text(`Invoice No: ${invoice.invoiceNumber}`)
        .text(`Date of Issue: ${new Date(invoice.issuedAt).toLocaleDateString("en-IN")}`)
        .text(`Payment Currency: ${invoice.currency}`);

      doc
        .fontSize(10)
        .font("Helvetica-Bold")
        .fillColor("#374151")
        .text("BILLED TO (PATIENT)", 300, metaY)
        .font("Helvetica")
        .fillColor("#4b5563")
        .text(`Name: ${patientUser?.fullName || "Patient"}`)
        .text(`Patient ID: ${invoice.patientId.toString().slice(-8).toUpperCase()}`)
        .text(`Phone: ${patientUser?.phone || "N/A"}`)
        .text(`Email: ${patientUser?.email || "N/A"}`);

      if (doctorUser) {
        doc.moveDown(0.5);
        doc
          .font("Helvetica-Bold")
          .fillColor("#374151")
          .text("CONSULTING DOCTOR:")
          .font("Helvetica")
          .fillColor("#4b5563")
          .text(`${doctorUser.fullName} (${doctorDetails?.specialization || "General Medicine"})`);
      }

      doc.moveDown(1.5);

      // Table Header
      const tableTop = doc.y;
      doc.rect(40, tableTop, 515, 22).fill("#f3f4f6");

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#1f2937")
        .text("NO.", 45, tableTop + 6)
        .text("DESCRIPTION / SERVICE", 75, tableTop + 6)
        .text("QTY", 320, tableTop + 6, { width: 40, align: "center" })
        .text("UNIT PRICE (INR)", 380, tableTop + 6, { width: 80, align: "right" })
        .text("AMOUNT (INR)", 470, tableTop + 6, { width: 80, align: "right" });

      let currentY = tableTop + 24;

      // Table Rows
      doc.font("Helvetica").fontSize(9).fillColor("#374151");
      invoice.lineItems.forEach((item, index) => {
        doc.rect(40, currentY, 515, 20).strokeColor("#f3f4f6").stroke();

        doc
          .text(`${index + 1}`, 45, currentY + 5)
          .text(item.description, 75, currentY + 5, { width: 235 })
          .text(`${item.quantity}`, 320, currentY + 5, { width: 40, align: "center" })
          .text(`Rs. ${item.unitPrice.toFixed(2)}`, 380, currentY + 5, {
            width: 80,
            align: "right",
          })
          .text(`Rs. ${item.amount.toFixed(2)}`, 470, currentY + 5, { width: 80, align: "right" });

        currentY += 22;
      });

      // Summary Box
      currentY += 10;
      const summaryX = 350;

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#4b5563")
        .text("Subtotal:", summaryX, currentY)
        .text(`Rs. ${invoice.subtotal.toFixed(2)}`, 470, currentY, { width: 80, align: "right" });

      if (invoice.discount > 0) {
        currentY += 15;
        doc
          .text("Discount:", summaryX, currentY)
          .text(`- Rs. ${invoice.discount.toFixed(2)}`, 470, currentY, {
            width: 80,
            align: "right",
          });
      }

      if (invoice.taxAmount > 0) {
        currentY += 15;
        doc
          .text(`GST / Taxes (${invoice.taxRate}%):`, summaryX, currentY)
          .text(`Rs. ${invoice.taxAmount.toFixed(2)}`, 470, currentY, {
            width: 80,
            align: "right",
          });
      }

      currentY += 18;
      doc.rect(summaryX - 10, currentY - 4, 215, 24).fill("#ecfdf5");

      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#065f46")
        .text("TOTAL AMOUNT:", summaryX, currentY + 2)
        .text(`Rs. ${invoice.total.toFixed(2)}`, 470, currentY + 2, { width: 80, align: "right" });

      // QR Code & Verification Block
      const qrY = Math.max(currentY + 50, 650);

      doc.image(qrCodeBuffer, 40, qrY, { width: 75, height: 75 });

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#111827")
        .text("VERIFY RECEIPT AUTHENTICITY", 125, qrY + 10)
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#6b7280")
        .text(
          "Scan the QR code to verify this medical invoice on the official MediCare 360 portal.",
          125,
          qrY + 24,
          { width: 400 }
        )
        .text(`Verification URL: ${verificationUrl}`, 125, qrY + 36, { width: 400 })
        .text(
          "This is an electronically generated hospital receipt. No signature is required.",
          125,
          qrY + 50,
          { width: 400 }
        );

      // Footer
      doc
        .fontSize(8)
        .fillColor("#9ca3af")
        .text(
          "Thank you for choosing MediCare 360. For billing inquiries, email accounts@medicare360.com",
          40,
          770,
          {
            align: "center",
            width: 515,
          }
        );

      doc.end();
    });
  }
}

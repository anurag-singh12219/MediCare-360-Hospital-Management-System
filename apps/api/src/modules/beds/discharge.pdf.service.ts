import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { IAdmission } from "./admission.model.js";
import { env } from "../../config/env.js";

export class DischargePdfService {
  /**
   * Generates a professional NABH-compliant hospital discharge summary PDF buffer.
   */
  static async generateDischargeSummaryPdfBuffer(admission: IAdmission): Promise<Buffer> {
    const verificationUrl = `${env.CORS_ORIGIN}/verify/admission/${admission._id.toString()}`;
    const qrCodeBuffer = await QRCode.toBuffer(verificationUrl, {
      margin: 1,
      width: 90,
      color: {
        dark: "#059669", // Emerald branding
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
        .fillColor("#047857") // Deep Emerald
        .fontSize(20)
        .font("Helvetica-Bold")
        .text("MediCare 360 Super Specialty Hospital", 40, 40)
        .fontSize(9)
        .font("Helvetica")
        .fillColor("#4b5563")
        .text("NABH Accredited Tertiary Healthcare Centre | Reg No: DL/HOSP/2024/8892")
        .text("Sector 62, Institutional Area, Noida, UP - 201309 | 24x7 Emergency: 108 / 112");

      doc.moveDown(0.5);
      doc.strokeColor("#e5e7eb").lineWidth(1).moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.6);

      // Title Banner
      doc
        .rect(40, doc.y, 515, 24)
        .fill("#ecfdf5")
        .fillColor("#065f46")
        .fontSize(12)
        .font("Helvetica-Bold")
        .text("INPATIENT CLINICAL DISCHARGE SUMMARY", 45, doc.y + 6, {
          align: "center",
          width: 505,
        });

      doc.moveDown(1.2);

      // Patient Demographics & Admission Metadata
      const startY = doc.y;
      doc
        .fontSize(10)
        .font("Helvetica-Bold")
        .fillColor("#111827")
        .text("PATIENT & ADMISSION DETAILS", 40, startY);

      doc.moveDown(0.4);
      const detailsTop = doc.y;

      // Left Column
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#374151")
        .text("Patient Name: ", 40, detailsTop)
        .font("Helvetica")
        .text(admission.patientName, 125, detailsTop)
        .font("Helvetica-Bold")
        .text("Contact No: ", 40, detailsTop + 15)
        .font("Helvetica")
        .text(admission.patientPhone || "N/A", 125, detailsTop + 15)
        .font("Helvetica-Bold")
        .text("Admission ID: ", 40, detailsTop + 30)
        .font("Helvetica")
        .text(admission._id.toString(), 125, detailsTop + 30)
        .font("Helvetica-Bold")
        .text("Admitted Ward: ", 40, detailsTop + 45)
        .font("Helvetica")
        .text(admission.ward, 125, detailsTop + 45);

      // Right Column
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .text("Date of Admission: ", 310, detailsTop)
        .font("Helvetica")
        .text(new Date(admission.admittedAt).toLocaleDateString("en-IN"), 420, detailsTop)
        .font("Helvetica-Bold")
        .text("Date of Discharge: ", 310, detailsTop + 15)
        .font("Helvetica")
        .text(
          admission.dischargedAt
            ? new Date(admission.dischargedAt).toLocaleDateString("en-IN")
            : "Under Care",
          420,
          detailsTop + 15
        )
        .font("Helvetica-Bold")
        .text("Total Stay Duration: ", 310, detailsTop + 30)
        .font("Helvetica")
        .text(`${admission.totalDays || 1} Day(s)`, 420, detailsTop + 30)
        .font("Helvetica-Bold")
        .text("Billing Status: ", 310, detailsTop + 45)
        .font("Helvetica")
        .text(admission.invoiceId ? "Invoice Generated" : "Settled", 420, detailsTop + 45);

      doc.y = detailsTop + 65;
      doc.strokeColor("#f3f4f6").lineWidth(1).moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.8);

      // Clinical Section: Reason for Admission
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#047857")
        .text("1. CHIEF COMPLAINT & ADMISSION INDICATION")
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#1f2937")
        .moveDown(0.2)
        .text(admission.admissionReason || "Acute inpatient medical care required.", {
          width: 515,
        });

      doc.moveDown(0.8);

      // Clinical Section: Final Discharge Diagnosis
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#047857")
        .text("2. FINAL DISCHARGE DIAGNOSIS")
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#1f2937")
        .moveDown(0.2)
        .text(
          admission.dischargeDiagnosis ||
            "Clinical evaluation complete. Stable for planned outpatient discharge.",
          { width: 515 }
        );

      doc.moveDown(0.8);

      // Clinical Section: Course in Hospital & Notes
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#047857")
        .text("3. CLINICAL SUMMARY & HOSPITAL COURSE")
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#1f2937")
        .moveDown(0.2)
        .text(
          admission.dischargeNotes ||
            "Patient responded favorably to conservative clinical management. Hemodynamically stable, afebrile, and oriented. Discharged with advice.",
          { width: 515 }
        );

      doc.moveDown(0.8);

      // Bed Transfer History (if any)
      if (admission.transfers && admission.transfers.length > 0) {
        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .fillColor("#047857")
          .text("4. INTRA-HOSPITAL TRANSFER HISTORY")
          .font("Helvetica")
          .fontSize(8)
          .fillColor("#374151")
          .moveDown(0.2);

        admission.transfers.forEach((t, idx) => {
          doc.text(
            `${idx + 1}. Transferred from ${t.fromWard} to ${t.toWard} on ${new Date(
              t.transferredAt
            ).toLocaleDateString("en-IN")}: ${t.reason}`,
            { width: 515 }
          );
        });
        doc.moveDown(0.8);
      }

      // Follow-up Advice
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#047857")
        .text("5. FOLLOW-UP CARE & INSTRUCTIONS")
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#1f2937")
        .moveDown(0.2)
        .text(
          `Review in Outpatient Department (OPD): ${
            admission.followUpDate || "7 days from discharge"
          }.\nEmergency Warning Signs: Seek immediate medical attention or call 108 in case of chest pain, shortness of breath, high fever, or loss of consciousness.`,
          { width: 515 }
        );

      doc.moveDown(1.5);

      // Footer with Signatures & QR Code
      const footerY = Math.max(doc.y, 650);

      // QR Code on bottom left
      doc.image(qrCodeBuffer, 40, footerY, { width: 70 });
      doc
        .fontSize(7)
        .font("Helvetica")
        .fillColor("#6b7280")
        .text("Scan QR code to verify", 40, footerY + 74)
        .text("authenticity on MediCare 360", 40, footerY + 82);

      // Doctor signature block on bottom right
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#111827")
        .text("Attending Medical Officer", 350, footerY + 40, { align: "right", width: 200 })
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#4b5563")
        .text("Department of Inpatient Medicine", 350, footerY + 54, { align: "right", width: 200 })
        .text("MediCare 360 Super Specialty Hospital", 350, footerY + 66, {
          align: "right",
          width: 200,
        })
        .text(`Generated: ${new Date().toLocaleString("en-IN")}`, 350, footerY + 78, {
          align: "right",
          width: 200,
        });

      doc.end();
    });
  }
}

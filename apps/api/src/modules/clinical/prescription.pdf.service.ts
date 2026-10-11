import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { IPrescription } from "./prescription.model.js";
import { Encounter } from "./encounter.model.js";
import { Patient } from "../patients/patient.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { IUser } from "../users/user.model.js";
import { env } from "../../config/env.js";

export class PrescriptionPdfService {
  /**
   * Generates a professional digital prescription PDF buffer with Rx items and QR verification.
   */
  static async generatePrescriptionPdfBuffer(prescription: IPrescription): Promise<Buffer> {
    // 1. Fetch details
    const [patientRaw, doctorRaw, encounter] = await Promise.all([
      Patient.findById(prescription.patientId).populate<{ userId: IUser }>("userId"),
      Doctor.findById(prescription.doctorId)
        .populate<{ userId: IUser }>("userId")
        .populate<{ name: string }>("departmentId"),
      Encounter.findById(prescription.encounterId),
    ]);

    const patient = patientRaw as unknown as {
      userId?: IUser;
      gender?: string;
      bloodGroup?: string;
      allergies?: string[];
      _id: unknown;
    } | null;
    const doctor = doctorRaw as unknown as {
      userId?: IUser;
      qualifications?: string;
      specialization?: string;
      departmentId?: { name?: string };
    } | null;

    const patientUser = patient?.userId;
    const doctorUser = doctor?.userId;
    const departmentName = doctor?.departmentId?.name || "General Medicine";

    // 2. Generate QR code for verification
    const verificationUrl = `${env.CORS_ORIGIN}/verify/prescription/${prescription.verificationHash}`;
    const qrCodeBuffer = await QRCode.toBuffer(verificationUrl, {
      margin: 1,
      width: 90,
      color: {
        dark: "#047857", // Deep emerald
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
        .fillColor("#047857")
        .fontSize(20)
        .font("Helvetica-Bold")
        .text("MediCare 360 Hospital & Healthcare", 40, 40)
        .fontSize(10)
        .font("Helvetica")
        .fillColor("#4b5563")
        .text("Plot 42, Health City, Sector 62, Gurugram, Haryana - 122001")
        .text("Phone: +91 124 456 7890 | Email: care@medicare360.com");

      doc.moveDown(0.5);
      doc.strokeColor("#10b981").lineWidth(2).moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(1);

      // Doctor Details (Left) & Date / QR (Right)
      const topInfoY = doc.y;
      doc
        .font("Helvetica-Bold")
        .fontSize(12)
        .fillColor("#111827")
        .text(`Dr. ${doctorUser?.fullName || "Specialist"}`, 40, topInfoY)
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#4b5563")
        .text(`${doctor?.qualifications || "MBBS, MD"} | ${doctor?.specialization || "Physician"}`)
        .text(`Department: ${departmentName}`);

      const issuedDateStr = new Date(prescription.createdAt).toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#111827")
        .text(`Date: ${issuedDateStr}`, 380, topInfoY)
        .font("Helvetica")
        .fillColor("#6b7280")
        .text(`Ref ID: ${prescription._id.toString().slice(-8).toUpperCase()}`, 380, topInfoY + 14);

      doc.moveDown(2);
      const patientCardY = Math.max(doc.y, topInfoY + 50);

      // Patient Info Card
      doc.rect(40, patientCardY, 515, 50).fillAndStroke("#f0fdf4", "#d1fae5");
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#065f46")
        .text("PATIENT INFORMATION", 50, patientCardY + 8)
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#1f2937")
        .text(`Name: ${patientUser?.fullName || "Patient"}`, 50, patientCardY + 22)
        .text(
          `Gender: ${patient?.gender || "N/A"}  |  Blood Group: ${patient?.bloodGroup || "N/A"}`,
          50,
          patientCardY + 34
        )
        .text(
          `Patient ID: ${patient?._id ? String(patient._id).slice(-8).toUpperCase() : "N/A"}`,
          350,
          patientCardY + 22
        )
        .text(
          `Known Allergies: ${patient?.allergies && patient.allergies.length > 0 ? patient.allergies.join(", ") : "None reported"}`,
          350,
          patientCardY + 34
        );

      doc.y = patientCardY + 60;

      // Clinical Summary (Vitals & Diagnosis)
      if (encounter) {
        const vitalsStr = [
          encounter.vitals?.bp ? `BP: ${encounter.vitals.bp}` : null,
          encounter.vitals?.pulse ? `Pulse: ${encounter.vitals.pulse} bpm` : null,
          encounter.vitals?.temp ? `Temp: ${encounter.vitals.temp} °F` : null,
          encounter.vitals?.spo2 ? `SpO2: ${encounter.vitals.spo2}%` : null,
          encounter.vitals?.weight ? `Weight: ${encounter.vitals.weight} kg` : null,
        ]
          .filter(Boolean)
          .join("  |  ");

        const diagStr =
          encounter.diagnosis && encounter.diagnosis.length > 0
            ? encounter.diagnosis.join(", ")
            : "Clinical evaluation";

        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .fillColor("#111827")
          .text("Clinical Observations & Diagnosis:")
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#4b5563")
          .text(`Vitals: ${vitalsStr || "Recorded in chart"}`)
          .text(`Diagnosis: ${diagStr}`);

        doc.moveDown(1);
      }

      // Rx Table Header
      doc
        .font("Helvetica-Bold")
        .fontSize(14)
        .fillColor("#047857")
        .text("Rx (Prescribed Medications)", 40, doc.y);
      doc.moveDown(0.5);

      const tableTop = doc.y;
      doc.rect(40, tableTop, 515, 20).fill("#10b981");

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#ffffff")
        .text("Medicine & Strength", 45, tableTop + 5, { width: 180 })
        .text("Dosage", 230, tableTop + 5, { width: 70 })
        .text("Frequency", 305, tableTop + 5, { width: 75 })
        .text("Duration", 385, tableTop + 5, { width: 60 })
        .text("Instructions", 450, tableTop + 5, { width: 100 });

      let currentY = tableTop + 22;

      prescription.items.forEach((item, index) => {
        const rowBg = index % 2 === 0 ? "#ffffff" : "#f9fafb";
        doc.rect(40, currentY, 515, 22).fill(rowBg);

        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#111827")
          .text(item.name, 45, currentY + 5, { width: 180 })
          .font("Helvetica")
          .fillColor("#374151")
          .text(item.dose, 230, currentY + 5, { width: 70 })
          .text(item.frequency, 305, currentY + 5, { width: 75 })
          .text(`${item.durationDays} days`, 385, currentY + 5, { width: 60 })
          .text(item.instructions || "-", 450, currentY + 5, { width: 100 });

        currentY += 22;
      });

      doc.y = currentY + 15;

      // Follow-up notes if present
      if (encounter?.followUpDate) {
        const followUpStr = new Date(encounter.followUpDate).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#047857")
          .text(`Recommended Follow-up Visit: ${followUpStr}`);
      }

      // Footer: Doctor Signature Box & Verification QR
      const footerY = 680;
      doc.strokeColor("#e5e7eb").lineWidth(1).moveTo(40, footerY).lineTo(555, footerY).stroke();

      // QR Code
      doc.image(qrCodeBuffer, 45, footerY + 10, { width: 75 });
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#6b7280")
        .text("Scan QR code to verify authenticity", 125, footerY + 30)
        .text("Public verifiable record (DPDP Compliant)", 125, footerY + 42);

      // Doctor signature block (Right)
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#111827")
        .text(`Dr. ${doctorUser?.fullName || "Specialist"}`, 400, footerY + 40, { align: "right" })
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#4b5563")
        .text("Authorized Digital Signoff", 400, footerY + 54, { align: "right" });

      doc.end();
    });
  }
}

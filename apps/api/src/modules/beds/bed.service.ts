import mongoose from "mongoose";
import { Bed, IBed } from "./bed.model.js";
import { Admission, IAdmission } from "./admission.model.js";
import {
  BedStatus,
  UpdateBedStatusInput,
  AdmitPatientInput,
  TransferBedInput,
  DischargePatientInput,
  BedOccupancyStats,
  WARD_PRICING,
  UserRole,
} from "@medicare360/shared";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";
import { InvoiceService } from "../invoices/invoice.service.js";
import { Patient } from "../patients/patient.model.js";
import { User } from "../users/user.model.js";
import { DischargePdfService } from "./discharge.pdf.service.js";
import { getSocketIO } from "../../sockets/socket.server.js";

const DEFAULT_BEDS = [
  // General Ward A (Daily Rate: ₹1,500)
  {
    bedNumber: "GW-101",
    ward: "General Ward A",
    dailyRate: 1500,
    status: BedStatus.OCCUPIED,
    patientName: "Ramesh Sharma",
    admittedAt: new Date(Date.now() - 86400000 * 2),
  },
  { bedNumber: "GW-102", ward: "General Ward A", dailyRate: 1500, status: BedStatus.FREE },
  { bedNumber: "GW-103", ward: "General Ward A", dailyRate: 1500, status: BedStatus.FREE },
  { bedNumber: "GW-104", ward: "General Ward A", dailyRate: 1500, status: BedStatus.CLEANING },
  { bedNumber: "GW-105", ward: "General Ward A", dailyRate: 1500, status: BedStatus.FREE },
  {
    bedNumber: "GW-106",
    ward: "General Ward A",
    dailyRate: 1500,
    status: BedStatus.OCCUPIED,
    patientName: "Anita Verma",
    admittedAt: new Date(Date.now() - 86400000),
  },
  { bedNumber: "GW-107", ward: "General Ward A", dailyRate: 1500, status: BedStatus.FREE },
  { bedNumber: "GW-108", ward: "General Ward A", dailyRate: 1500, status: BedStatus.FREE },

  // ICU (Daily Rate: ₹6,000)
  {
    bedNumber: "ICU-01",
    ward: "Intensive Care Unit (ICU)",
    dailyRate: 6000,
    status: BedStatus.OCCUPIED,
    patientName: "Sanjay Gupta",
    admittedAt: new Date(Date.now() - 86400000 * 3),
  },
  {
    bedNumber: "ICU-02",
    ward: "Intensive Care Unit (ICU)",
    dailyRate: 6000,
    status: BedStatus.FREE,
  },
  {
    bedNumber: "ICU-03",
    ward: "Intensive Care Unit (ICU)",
    dailyRate: 6000,
    status: BedStatus.CLEANING,
  },
  {
    bedNumber: "ICU-04",
    ward: "Intensive Care Unit (ICU)",
    dailyRate: 6000,
    status: BedStatus.FREE,
  },

  // Emergency Care (Daily Rate: ₹3,000)
  {
    bedNumber: "EM-01",
    ward: "Emergency Trauma Unit",
    dailyRate: 3000,
    status: BedStatus.OCCUPIED,
    patientName: "Vikram Malhotra",
    admittedAt: new Date(),
  },
  { bedNumber: "EM-02", ward: "Emergency Trauma Unit", dailyRate: 3000, status: BedStatus.FREE },
  { bedNumber: "EM-03", ward: "Emergency Trauma Unit", dailyRate: 3000, status: BedStatus.FREE },
  { bedNumber: "EM-04", ward: "Emergency Trauma Unit", dailyRate: 3000, status: BedStatus.FREE },

  // Deluxe Suite (Daily Rate: ₹4,500)
  { bedNumber: "DLX-201", ward: "Deluxe Private Suite", dailyRate: 4500, status: BedStatus.FREE },
  {
    bedNumber: "DLX-202",
    ward: "Deluxe Private Suite",
    dailyRate: 4500,
    status: BedStatus.OCCUPIED,
    patientName: "Pooja Mehta",
    admittedAt: new Date(Date.now() - 86400000),
  },
  { bedNumber: "DLX-203", ward: "Deluxe Private Suite", dailyRate: 4500, status: BedStatus.FREE },
  { bedNumber: "DLX-204", ward: "Deluxe Private Suite", dailyRate: 4500, status: BedStatus.FREE },
];

export class BedService {
  private static broadcastBedUpdate(event: string, payload: unknown): void {
    const io = getSocketIO();
    if (io) {
      io.emit(event, payload);
      io.emit("bed:updated", payload);
    }
  }

  static async seedBedsIfEmpty(): Promise<void> {
    const count = await Bed.countDocuments();
    if (count === 0) {
      const createdBeds = await Bed.insertMany(DEFAULT_BEDS);
      // Seed default active admissions for occupied beds
      for (const b of createdBeds) {
        if (b.status === BedStatus.OCCUPIED && b.patientName) {
          const adm = await Admission.create({
            patientName: b.patientName,
            bedId: b._id,
            ward: b.ward,
            dailyRate: b.dailyRate,
            admittedAt: b.admittedAt || new Date(),
            admissionReason: "Emergency inpatient hospital admission",
            status: "ADMITTED",
          });
          b.currentAdmissionId = adm._id;
          await b.save();
        }
      }
    }
  }

  static async getBeds(ward?: string): Promise<IBed[]> {
    await this.seedBedsIfEmpty();
    const filter = ward ? { ward } : {};
    return Bed.find(filter)
      .populate("currentAdmissionId")
      .populate("doctorId")
      .sort({ ward: 1, bedNumber: 1 });
  }

  static async getOccupancyStats(): Promise<BedOccupancyStats> {
    await this.seedBedsIfEmpty();
    const beds = await Bed.find().lean();
    const totalBeds = beds.length;
    const occupiedBeds = beds.filter((b) => b.status === BedStatus.OCCUPIED).length;
    const freeBeds = beds.filter((b) => b.status === BedStatus.FREE).length;
    const cleaningBeds = beds.filter((b) => b.status === BedStatus.CLEANING).length;
    const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    const wards = Array.from(new Set(beds.map((b) => b.ward)));
    const wardBreakdown = wards.map((w) => {
      const wardBeds = beds.filter((b) => b.ward === w);
      const wTotal = wardBeds.length;
      const wOccupied = wardBeds.filter((b) => b.status === BedStatus.OCCUPIED).length;
      const wFree = wardBeds.filter((b) => b.status === BedStatus.FREE).length;
      const wCleaning = wardBeds.filter((b) => b.status === BedStatus.CLEANING).length;
      const wRate = wTotal > 0 ? Math.round((wOccupied / wTotal) * 100) : 0;
      const dailyRate = wardBeds[0]?.dailyRate || WARD_PRICING[w] || 1500;
      return {
        ward: w,
        total: wTotal,
        occupied: wOccupied,
        free: wFree,
        cleaning: wCleaning,
        occupancyRate: wRate,
        dailyRate,
      };
    });

    return {
      totalBeds,
      occupiedBeds,
      freeBeds,
      cleaningBeds,
      occupancyRate,
      wardBreakdown,
    };
  }

  /**
   * Atomic patient admission to an available FREE bed.
   * Throws 409 Conflict if bed is already occupied or under cleaning.
   */
  static async admitPatient(
    input: AdmitPatientInput,
    actorId?: string
  ): Promise<{ bed: IBed; admission: IAdmission }> {
    await this.seedBedsIfEmpty();

    const admissionDate = new Date();

    let patientObjectId: mongoose.Types.ObjectId | null = input.patientId
      ? new mongoose.Types.ObjectId(input.patientId)
      : null;

    if (!patientObjectId && input.patientPhone) {
      const existingUser = await User.findOne({ phone: input.patientPhone });
      if (existingUser) {
        throw AppError.badRequest(
          "A patient account with this phone number already exists. Please select the existing patient explicitly to link this admission."
        );
      }
      const user = await User.create({
        fullName: input.patientName,
        phone: input.patientPhone,
        email: `inpatient.${Date.now()}.${Math.floor(Math.random() * 10000)}@medicare360.local`,
        passwordHash: "INPATIENT_UNREGISTERED",
        role: UserRole.PATIENT,
        isVerified: true,
      });
      const patient = await Patient.create({
        userId: user._id,
        allergies: [],
        chronicConditions: [],
      });
      patientObjectId = patient._id;
    }

    // 1. Atomic compare-and-swap reservation
    const bed = await Bed.findOneAndUpdate(
      { _id: input.bedId, status: BedStatus.FREE },
      {
        $set: {
          status: BedStatus.OCCUPIED,
          patientName: input.patientName,
          patientPhone: input.patientPhone || null,
          patientId: patientObjectId,
          doctorId: input.doctorId ? new mongoose.Types.ObjectId(input.doctorId) : null,
          notes: input.notes || null,
          admittedAt: admissionDate,
        },
      },
      { new: true }
    );

    if (!bed) {
      throw AppError.conflict("Bed is not available or already occupied");
    }

    // 2. Create Admission Record
    const dailyRate = bed.dailyRate || WARD_PRICING[bed.ward] || 1500;
    const admission = await Admission.create({
      patientId: patientObjectId,
      patientName: input.patientName,
      patientPhone: input.patientPhone || null,
      doctorId: input.doctorId ? new mongoose.Types.ObjectId(input.doctorId) : null,
      bedId: bed._id,
      ward: bed.ward,
      dailyRate,
      admittedAt: admissionDate,
      admissionReason: input.admissionReason,
      status: "ADMITTED",
    });

    bed.currentAdmissionId = admission._id;
    await bed.save();

    // 3. Audit Logging
    await AuditService.log({
      actorId: actorId || null,
      action: "BED_ADMITTED",
      resourceType: "BED",
      resourceId: bed._id.toString(),
      diff: {
        bedNumber: bed.bedNumber,
        ward: bed.ward,
        patientName: input.patientName,
        admissionId: admission._id.toString(),
      },
    });

    // 4. Real-Time Broadcast
    this.broadcastBedUpdate("bed:admitted", {
      bedId: bed._id.toString(),
      bedNumber: bed.bedNumber,
      ward: bed.ward,
      status: BedStatus.OCCUPIED,
      patientName: input.patientName,
      admissionId: admission._id.toString(),
    });

    return { bed, admission };
  }

  /**
   * Atomic bed transfer from one bed to another.
   */
  static async transferPatient(
    input: TransferBedInput,
    actorId?: string
  ): Promise<{ fromBed: IBed; toBed: IBed; admission: IAdmission }> {
    const sourceBed = await Bed.findOneAndUpdate(
      { _id: input.fromBedId, status: BedStatus.OCCUPIED },
      { $set: { status: BedStatus.CLEANING, notes: "Transfer in progress" } },
      { new: false }
    );
    if (!sourceBed) {
      throw AppError.badRequest("Source bed must be currently occupied to transfer");
    }

    const restoreSourceBed = async () => {
      await Bed.findByIdAndUpdate(sourceBed._id, {
        $set: {
          status: BedStatus.OCCUPIED,
          patientName: sourceBed.patientName,
          patientPhone: sourceBed.patientPhone,
          patientId: sourceBed.patientId,
          doctorId: sourceBed.doctorId,
          currentAdmissionId: sourceBed.currentAdmissionId,
          admittedAt: sourceBed.admittedAt,
          notes: sourceBed.notes,
        },
      });
    };

    let targetBed: IBed | null = null;
    try {
      targetBed = await Bed.findOneAndUpdate(
        { _id: input.toBedId, status: BedStatus.FREE },
        {
          $set: {
            status: BedStatus.OCCUPIED,
            patientName: sourceBed.patientName,
            patientPhone: sourceBed.patientPhone,
            patientId: sourceBed.patientId,
            doctorId: sourceBed.doctorId,
            currentAdmissionId: sourceBed.currentAdmissionId,
            admittedAt: sourceBed.admittedAt,
            notes: `Transferred from ${sourceBed.bedNumber} (${sourceBed.ward})`,
          },
        },
        { new: true }
      );

      if (!targetBed) {
        await restoreSourceBed();
        throw AppError.conflict("Target bed is not available or already occupied");
      }

      // Update active admission with transfer history
      let admission: IAdmission | null = null;
      if (sourceBed.currentAdmissionId) {
        admission = await Admission.findByIdAndUpdate(
          sourceBed.currentAdmissionId,
          {
            $set: {
              bedId: targetBed._id,
              ward: targetBed.ward,
              dailyRate: targetBed.dailyRate,
            },
            $push: {
              transfers: {
                fromBedId: sourceBed._id,
                toBedId: targetBed._id,
                fromWard: sourceBed.ward,
                toWard: targetBed.ward,
                transferredAt: new Date(),
                reason: input.reason,
              },
            },
          },
          { new: true }
        );
      }

      // Complete source bed cleanup
      await Bed.findByIdAndUpdate(sourceBed._id, {
        $set: {
          status: BedStatus.CLEANING,
          patientName: null,
          patientPhone: null,
          patientId: null,
          doctorId: null,
          currentAdmissionId: null,
          admittedAt: null,
          notes: `Needs sanitization after transfer of patient to ${targetBed.bedNumber}`,
        },
      });

      await AuditService.log({
        actorId: actorId || null,
        action: "BED_TRANSFERRED",
        resourceType: "BED",
        resourceId: targetBed._id.toString(),
        diff: {
          fromBed: sourceBed.bedNumber,
          toBed: targetBed.bedNumber,
          reason: input.reason,
        },
      });

      this.broadcastBedUpdate("bed:transferred", {
        fromBedId: sourceBed._id.toString(),
        toBedId: targetBed._id.toString(),
        fromBedNumber: sourceBed.bedNumber,
        toBedNumber: targetBed.bedNumber,
        patientName: targetBed.patientName,
      });

      return { fromBed: sourceBed, toBed: targetBed, admission: admission as IAdmission };
    } catch (err) {
      if (targetBed) {
        await Bed.findByIdAndUpdate(targetBed._id, {
          $set: {
            status: BedStatus.FREE,
            patientName: null,
            patientPhone: null,
            patientId: null,
            doctorId: null,
            currentAdmissionId: null,
            admittedAt: null,
            notes: null,
          },
        });
      }
      await restoreSourceBed();
      throw err;
    }
  }

  /**
   * Discharge patient: generates Final Inpatient Tax Invoice & Discharge Summary PDF.
   */
  static async dischargePatient(
    input: DischargePatientInput,
    actorId?: string
  ): Promise<{
    bed: IBed;
    admission: IAdmission;
    invoice: unknown;
    pdfBuffer: Buffer;
  }> {
    // Atomically claim the occupied bed
    const bed = await Bed.findOneAndUpdate(
      { _id: input.bedId, status: BedStatus.OCCUPIED },
      { $set: { status: BedStatus.CLEANING, notes: "Discharge in progress" } },
      { new: false }
    );
    if (!bed) {
      throw AppError.badRequest("Bed is not currently occupied");
    }

    const restoreBedClaim = async () => {
      await Bed.findByIdAndUpdate(bed._id, {
        $set: {
          status: BedStatus.OCCUPIED,
          patientName: bed.patientName,
          patientPhone: bed.patientPhone,
          patientId: bed.patientId,
          doctorId: bed.doctorId,
          currentAdmissionId: bed.currentAdmissionId,
          admittedAt: bed.admittedAt,
          notes: bed.notes,
        },
      });
    };

    let admissionSaved = false;
    try {
      // Find active admission
      const admission = bed.currentAdmissionId
        ? await Admission.findById(bed.currentAdmissionId)
        : await Admission.findOne({ bedId: bed._id, status: "ADMITTED" }).sort({ admittedAt: -1 });

      if (!admission) {
        await restoreBedClaim();
        throw AppError.notFound("No active admission record found for this bed");
      }

      const dischargeDate = new Date();
      const admitDate = new Date(admission.admittedAt);
      const msDiff = dischargeDate.getTime() - admitDate.getTime();
      const stayDays = Math.max(1, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));
      const dailyRate = bed.dailyRate || WARD_PRICING[bed.ward] || 1500;
      const totalBedCharges = stayDays * dailyRate;

      // Resolve patient for invoice creation - only use admission.patientId!
      const invoicePatientId = admission.patientId ? admission.patientId.toString() : null;

      // 1. Generate Final Inpatient Invoice
      let invoice = null;
      if (invoicePatientId) {
        invoice = await InvoiceService.createInvoice({
          patientId: invoicePatientId,
          doctorId: admission.doctorId ? admission.doctorId.toString() : undefined,
          lineItems: [
            {
              description: `IPD Bed Charges: ${bed.ward} (Bed ${bed.bedNumber}) - ${stayDays} Day(s)`,
              quantity: stayDays,
              unitPrice: dailyRate,
              amount: totalBedCharges,
            },
          ],
          taxRate: 18, // 18% GST standard hospital billing
          discount: 0,
        });
      }

      // 2. Update Admission Record
      admission.status = "DISCHARGED";
      admission.dischargedAt = dischargeDate;
      admission.totalDays = stayDays;
      admission.totalBedCharges = totalBedCharges;
      admission.dischargeDiagnosis = input.dischargeDiagnosis;
      admission.dischargeNotes = input.dischargeNotes;
      admission.followUpDate = input.followUpDate || null;
      if (invoice) {
        admission.invoiceId = invoice._id;
      }
      await admission.save();
      admissionSaved = true;

      // 3. Mark Bed as CLEANING
      const prevPatient = bed.patientName;
      bed.status = BedStatus.CLEANING;
      bed.patientName = null;
      bed.patientPhone = null;
      bed.patientId = null;
      bed.doctorId = null;
      bed.currentAdmissionId = null;
      bed.admittedAt = null;
      bed.notes = `Needs sanitization following discharge of ${prevPatient || "patient"}`;
      await bed.save();

      // 4. Generate Discharge Summary PDF Buffer
      const pdfBuffer = await DischargePdfService.generateDischargeSummaryPdfBuffer(admission);

      // 5. Audit Logging
      await AuditService.log({
        actorId: actorId || null,
        action: "BED_DISCHARGED",
        resourceType: "BED",
        resourceId: bed._id.toString(),
        diff: {
          bedNumber: bed.bedNumber,
          ward: bed.ward,
          stayDays,
          totalBedCharges,
          invoiceId: invoice?._id?.toString(),
        },
      });

      this.broadcastBedUpdate("bed:discharged", {
        bedId: bed._id.toString(),
        bedNumber: bed.bedNumber,
        ward: bed.ward,
        status: BedStatus.CLEANING,
        admissionId: admission._id.toString(),
        invoiceNumber: invoice?.invoiceNumber,
      });

      return { bed, admission, invoice, pdfBuffer };
    } catch (err) {
      if (!admissionSaved) {
        await restoreBedClaim();
      } else {
        await Bed.findByIdAndUpdate(bed._id, {
          $set: {
            status: BedStatus.CLEANING,
            patientName: null,
            patientPhone: null,
            patientId: null,
            doctorId: null,
            currentAdmissionId: null,
            admittedAt: null,
            notes: `Needs sanitization following discharge of ${bed.patientName || "patient"}`,
          },
        });
      }
      throw err;
    }
  }

  /**
   * Mark a cleaning bed as FREE & ready for next admission.
   */
  static async markBedCleaned(bedId: string, actorId?: string): Promise<IBed> {
    const bed = await Bed.findOneAndUpdate(
      {
        _id: bedId,
        status: BedStatus.CLEANING,
        notes: { $nin: ["Transfer in progress", "Discharge in progress"] },
        currentAdmissionId: null,
      },
      { $set: { status: BedStatus.FREE, notes: null } },
      { new: true }
    );
    if (!bed) {
      const existing = await Bed.findById(bedId);
      if (!existing) {
        throw AppError.notFound("Bed not found");
      }
      if (
        existing.status !== BedStatus.CLEANING ||
        existing.currentAdmissionId !== null ||
        existing.notes === "Transfer in progress" ||
        existing.notes === "Discharge in progress"
      ) {
        throw AppError.conflict(
          "Bed cannot be marked free while an operation or admission is in progress"
        );
      }
      throw AppError.conflict("Bed is not currently in CLEANING status");
    }

    await AuditService.log({
      actorId: actorId || null,
      action: "BED_CLEANED",
      resourceType: "BED",
      resourceId: bed._id.toString(),
      diff: {
        bedNumber: bed.bedNumber,
        ward: bed.ward,
        status: BedStatus.FREE,
      },
    });

    this.broadcastBedUpdate("bed:cleaned", {
      bedId: bed._id.toString(),
      bedNumber: bed.bedNumber,
      ward: bed.ward,
      status: BedStatus.FREE,
    });

    return bed;
  }

  static async updateBedStatus(
    bedId: string,
    input: UpdateBedStatusInput,
    actorId?: string
  ): Promise<IBed> {
    const bed = await Bed.findById(bedId);
    if (!bed) {
      throw AppError.notFound("Bed not found");
    }

    const previousStatus = bed.status;
    bed.status = input.status;

    if (input.status === BedStatus.OCCUPIED) {
      bed.patientName = input.patientName || bed.patientName || "Admitted Patient";
      bed.admittedAt = new Date();
    } else if (input.status === BedStatus.FREE) {
      bed.patientName = null;
      bed.admittedAt = null;
      bed.currentAdmissionId = null;
    }

    if (input.notes !== undefined) {
      bed.notes = input.notes;
    }

    await bed.save();

    await AuditService.log({
      actorId: actorId || null,
      action: "BED_STATUS_UPDATED",
      resourceType: "BED",
      resourceId: bed._id.toString(),
      diff: {
        bedNumber: bed.bedNumber,
        ward: bed.ward,
        from: previousStatus,
        to: input.status,
      },
    });

    this.broadcastBedUpdate("bed:status_changed", {
      bedId: bed._id.toString(),
      bedNumber: bed.bedNumber,
      status: input.status,
    });

    return bed;
  }

  static async getAdmissionById(admissionId: string): Promise<IAdmission> {
    const admission = await Admission.findById(admissionId).populate("bedId");
    if (!admission) {
      throw AppError.notFound("Admission record not found");
    }
    return admission;
  }
}

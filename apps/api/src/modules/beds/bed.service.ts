import { Bed, IBed } from "./bed.model.js";
import { BedStatus, UpdateBedStatusInput } from "@medicare360/shared";
import { AppError } from "../../common/errors/AppError.js";
import { AuditService } from "../audit/audit.service.js";

const DEFAULT_BEDS = [
  // General Ward A
  {
    bedNumber: "GW-101",
    ward: "General Ward A",
    status: BedStatus.OCCUPIED,
    patientName: "Ramesh Sharma",
    admittedAt: new Date(Date.now() - 86400000 * 2),
  },
  { bedNumber: "GW-102", ward: "General Ward A", status: BedStatus.FREE },
  { bedNumber: "GW-103", ward: "General Ward A", status: BedStatus.FREE },
  { bedNumber: "GW-104", ward: "General Ward A", status: BedStatus.CLEANING },
  { bedNumber: "GW-105", ward: "General Ward A", status: BedStatus.FREE },
  {
    bedNumber: "GW-106",
    ward: "General Ward A",
    status: BedStatus.OCCUPIED,
    patientName: "Anita Verma",
    admittedAt: new Date(Date.now() - 86400000),
  },
  { bedNumber: "GW-107", ward: "General Ward A", status: BedStatus.FREE },
  { bedNumber: "GW-108", ward: "General Ward A", status: BedStatus.FREE },

  // ICU
  {
    bedNumber: "ICU-01",
    ward: "Intensive Care Unit (ICU)",
    status: BedStatus.OCCUPIED,
    patientName: "Sanjay Gupta",
    admittedAt: new Date(Date.now() - 86400000 * 3),
  },
  { bedNumber: "ICU-02", ward: "Intensive Care Unit (ICU)", status: BedStatus.FREE },
  { bedNumber: "ICU-03", ward: "Intensive Care Unit (ICU)", status: BedStatus.CLEANING },
  { bedNumber: "ICU-04", ward: "Intensive Care Unit (ICU)", status: BedStatus.FREE },

  // Emergency Care
  {
    bedNumber: "EM-01",
    ward: "Emergency Trauma Unit",
    status: BedStatus.OCCUPIED,
    patientName: "Vikram Malhotra",
    admittedAt: new Date(),
  },
  { bedNumber: "EM-02", ward: "Emergency Trauma Unit", status: BedStatus.FREE },
  { bedNumber: "EM-03", ward: "Emergency Trauma Unit", status: BedStatus.FREE },
  { bedNumber: "EM-04", ward: "Emergency Trauma Unit", status: BedStatus.FREE },

  // Deluxe Suite
  { bedNumber: "DLX-201", ward: "Deluxe Private Suite", status: BedStatus.FREE },
  {
    bedNumber: "DLX-202",
    ward: "Deluxe Private Suite",
    status: BedStatus.OCCUPIED,
    patientName: "Pooja Mehta",
    admittedAt: new Date(Date.now() - 86400000),
  },
  { bedNumber: "DLX-203", ward: "Deluxe Private Suite", status: BedStatus.FREE },
  { bedNumber: "DLX-204", ward: "Deluxe Private Suite", status: BedStatus.FREE },
];

export class BedService {
  static async seedBedsIfEmpty(): Promise<void> {
    const count = await Bed.countDocuments();
    if (count === 0) {
      await Bed.insertMany(DEFAULT_BEDS);
    }
  }

  static async getBeds(ward?: string): Promise<IBed[]> {
    await this.seedBedsIfEmpty();
    const filter = ward ? { ward } : {};
    return Bed.find(filter).sort({ ward: 1, bedNumber: 1 });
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

    return bed;
  }
}

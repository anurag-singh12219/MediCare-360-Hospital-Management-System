import mongoose, { Document, Model, Schema } from "mongoose";

export interface IBedTransfer {
  fromBedId: mongoose.Types.ObjectId;
  toBedId: mongoose.Types.ObjectId;
  fromWard: string;
  toWard: string;
  transferredAt: Date;
  reason: string;
}

export interface IAdmission extends Document {
  _id: mongoose.Types.ObjectId;
  patientId?: mongoose.Types.ObjectId | null;
  patientName: string;
  patientPhone?: string | null;
  doctorId?: mongoose.Types.ObjectId | null;
  bedId: mongoose.Types.ObjectId;
  ward: string;
  dailyRate: number;
  admittedAt: Date;
  dischargedAt?: Date | null;
  transfers: IBedTransfer[];
  admissionReason: string;
  dischargeDiagnosis?: string | null;
  dischargeNotes?: string | null;
  followUpDate?: string | null;
  status: "ADMITTED" | "DISCHARGED";
  totalDays?: number | null;
  totalBedCharges?: number | null;
  invoiceId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const BedTransferSchema = new Schema<IBedTransfer>(
  {
    fromBedId: { type: Schema.Types.ObjectId, ref: "Bed", required: true },
    toBedId: { type: Schema.Types.ObjectId, ref: "Bed", required: true },
    fromWard: { type: String, required: true },
    toWard: { type: String, required: true },
    transferredAt: { type: Date, default: Date.now },
    reason: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const AdmissionSchema = new Schema<IAdmission>(
  {
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      default: null,
      index: true,
    },
    patientName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    patientPhone: {
      type: String,
      default: null,
      trim: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      default: null,
    },
    bedId: {
      type: Schema.Types.ObjectId,
      ref: "Bed",
      required: true,
      index: true,
    },
    ward: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    dailyRate: {
      type: Number,
      required: true,
      min: 0,
    },
    admittedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    dischargedAt: {
      type: Date,
      default: null,
    },
    transfers: {
      type: [BedTransferSchema],
      default: [],
    },
    admissionReason: {
      type: String,
      required: true,
      trim: true,
    },
    dischargeDiagnosis: {
      type: String,
      default: null,
      trim: true,
    },
    dischargeNotes: {
      type: String,
      default: null,
      trim: true,
    },
    followUpDate: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ["ADMITTED", "DISCHARGED"],
      default: "ADMITTED",
      index: true,
    },
    totalDays: {
      type: Number,
      default: null,
    },
    totalBedCharges: {
      type: Number,
      default: null,
    },
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

AdmissionSchema.index({ status: 1, admittedAt: -1 });

export const Admission: Model<IAdmission> = mongoose.model<IAdmission>(
  "Admission",
  AdmissionSchema
);

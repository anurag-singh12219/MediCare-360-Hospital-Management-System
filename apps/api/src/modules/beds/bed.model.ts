import mongoose, { Document, Model, Schema } from "mongoose";
import { BedStatus } from "@medicare360/shared";

export interface IBed extends Document {
  _id: mongoose.Types.ObjectId;
  bedNumber: string;
  ward: string;
  departmentId?: mongoose.Types.ObjectId | null;
  dailyRate: number;
  status: BedStatus;
  currentAdmissionId?: mongoose.Types.ObjectId | null;
  patientId?: mongoose.Types.ObjectId | null;
  patientName?: string | null;
  patientPhone?: string | null;
  doctorId?: mongoose.Types.ObjectId | null;
  notes?: string | null;
  admittedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const BedSchema = new Schema<IBed>(
  {
    bedNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    ward: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    dailyRate: {
      type: Number,
      required: true,
      default: 1500,
      min: 0,
    },
    status: {
      type: String,
      enum: Object.values(BedStatus),
      default: BedStatus.FREE,
      index: true,
    },
    currentAdmissionId: {
      type: Schema.Types.ObjectId,
      ref: "Admission",
      default: null,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      default: null,
    },
    patientName: {
      type: String,
      default: null,
      trim: true,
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
    notes: {
      type: String,
      default: null,
      trim: true,
    },
    admittedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

BedSchema.index({ ward: 1, status: 1 });

export const Bed: Model<IBed> = mongoose.model<IBed>("Bed", BedSchema);

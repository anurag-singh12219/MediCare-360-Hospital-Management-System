import mongoose, { Document, Model, Schema } from "mongoose";
import { BedStatus } from "@medicare360/shared";

export interface IBed extends Document {
  _id: mongoose.Types.ObjectId;
  bedNumber: string;
  ward: string;
  departmentId?: mongoose.Types.ObjectId | null;
  status: BedStatus;
  patientName?: string | null;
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
    status: {
      type: String,
      enum: Object.values(BedStatus),
      default: BedStatus.FREE,
      index: true,
    },
    patientName: {
      type: String,
      default: null,
      trim: true,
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

export const Bed: Model<IBed> = mongoose.model<IBed>("Bed", BedSchema);

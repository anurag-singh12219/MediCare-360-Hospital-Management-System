import mongoose, { Document, Model, Schema } from "mongoose";

export interface IPrescriptionItem {
  medicineId?: mongoose.Types.ObjectId;
  name: string;
  genericName?: string;
  drugClass?: string;
  dose: string;
  frequency: string;
  durationDays: number;
  instructions?: string;
}

export interface ISafetyWarning {
  type: "ALLERGY" | "DUPLICATE_CLASS" | "INTERACTION";
  severity: "CONTRAINDICATED" | "MAJOR" | "MODERATE" | "MINOR";
  message: string;
  details?: unknown;
}

export interface IPrescription extends Document {
  _id: mongoose.Types.ObjectId;
  encounterId: mongoose.Types.ObjectId;
  appointmentId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  items: IPrescriptionItem[];
  warnings: ISafetyWarning[];
  overrideAcknowledged: boolean;
  overrideReason?: string;
  verificationHash: string;
  pdfUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PrescriptionItemSchema = new Schema<IPrescriptionItem>(
  {
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: "Medicine",
      default: null,
    },
    name: { type: String, required: true, trim: true },
    genericName: { type: String, trim: true },
    drugClass: { type: String, trim: true },
    dose: { type: String, required: true, trim: true },
    frequency: { type: String, required: true, trim: true },
    durationDays: { type: Number, required: true, min: 1 },
    instructions: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const SafetyWarningSchema = new Schema<ISafetyWarning>(
  {
    type: {
      type: String,
      enum: ["ALLERGY", "DUPLICATE_CLASS", "INTERACTION"],
      required: true,
    },
    severity: {
      type: String,
      enum: ["CONTRAINDICATED", "MAJOR", "MODERATE", "MINOR"],
      required: true,
    },
    message: { type: String, required: true },
    details: { type: Schema.Types.Mixed },
  },
  { _id: false }
);

const PrescriptionSchema = new Schema<IPrescription>(
  {
    encounterId: {
      type: Schema.Types.ObjectId,
      ref: "Encounter",
      required: true,
      index: true,
    },
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    items: {
      type: [PrescriptionItemSchema],
      required: true,
      default: [],
    },
    warnings: {
      type: [SafetyWarningSchema],
      default: [],
    },
    overrideAcknowledged: {
      type: Boolean,
      default: false,
    },
    overrideReason: {
      type: String,
      trim: true,
    },
    verificationHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    pdfUrl: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        const result = ret as Record<string, unknown>;
        result.id = ret._id?.toString();
        return result;
      },
    },
  }
);

PrescriptionSchema.index({ patientId: 1, createdAt: -1 });

export const Prescription: Model<IPrescription> = mongoose.model<IPrescription>(
  "Prescription",
  PrescriptionSchema
);

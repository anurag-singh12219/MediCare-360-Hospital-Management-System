import mongoose, { Document, Model, Schema } from "mongoose";

export interface IVitals {
  bp?: string;
  pulse?: number;
  temp?: number;
  spo2?: number;
  weight?: number;
}

export interface IEncounter extends Document {
  _id: mongoose.Types.ObjectId;
  appointmentId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  vitals: IVitals;
  complaints?: string;
  diagnosis: string[];
  notes?: string;
  followUpDate?: Date | null;
  status: "DRAFT" | "COMPLETED";
  createdAt: Date;
  updatedAt: Date;
}

const EncounterSchema = new Schema<IEncounter>(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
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
    vitals: {
      bp: { type: String, trim: true },
      pulse: { type: Number },
      temp: { type: Number },
      spo2: { type: Number },
      weight: { type: Number },
    },
    complaints: {
      type: String,
      trim: true,
      default: "",
    },
    diagnosis: {
      type: [String],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    followUpDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["DRAFT", "COMPLETED"],
      default: "DRAFT",
      index: true,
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

EncounterSchema.index({ patientId: 1, createdAt: -1 });
EncounterSchema.index({ doctorId: 1, createdAt: -1 });

export const Encounter: Model<IEncounter> = mongoose.model<IEncounter>(
  "Encounter",
  EncounterSchema
);

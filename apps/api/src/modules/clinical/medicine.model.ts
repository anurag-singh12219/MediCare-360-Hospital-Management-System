import mongoose, { Document, Model, Schema } from "mongoose";

export interface IMedicine extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  genericName: string;
  drugClass: string;
  form: "TABLET" | "CAPSULE" | "SYRUP" | "INJECTION" | "DROPS" | "OINTMENT";
  strength: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MedicineSchema = new Schema<IMedicine>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    genericName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    drugClass: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    form: {
      type: String,
      enum: ["TABLET", "CAPSULE", "SYRUP", "INJECTION", "DROPS", "OINTMENT"],
      default: "TABLET",
    },
    strength: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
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

MedicineSchema.index({ name: "text", genericName: "text" });

export const Medicine: Model<IMedicine> = mongoose.model<IMedicine>("Medicine", MedicineSchema);

export interface IInteraction extends Document {
  _id: mongoose.Types.ObjectId;
  drugClassA: string;
  drugClassB: string;
  severity: "CONTRAINDICATED" | "MAJOR" | "MODERATE" | "MINOR";
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const InteractionSchema = new Schema<IInteraction>(
  {
    drugClassA: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    drugClassB: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ["CONTRAINDICATED", "MAJOR", "MODERATE", "MINOR"],
      required: true,
    },
    note: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

InteractionSchema.index({ drugClassA: 1, drugClassB: 1 });

export const Interaction: Model<IInteraction> = mongoose.model<IInteraction>(
  "Interaction",
  InteractionSchema
);

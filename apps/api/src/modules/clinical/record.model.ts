import mongoose, { Document, Model, Schema } from "mongoose";

export interface IMedicalRecord extends Document {
  _id: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  type: "REPORT" | "SCAN" | "OTHER" | "PRESCRIPTION";
  title: string;
  description?: string;
  fileUrl: string;
  fileType?: string;
  fileSize?: number;
  uploadedBy: {
    userId: mongoose.Types.ObjectId;
    role: string;
  };
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const MedicalRecordSchema = new Schema<IMedicalRecord>(
  {
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["REPORT", "SCAN", "OTHER", "PRESCRIPTION"],
      default: "REPORT",
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    fileUrl: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: {
      type: String,
      default: "application/pdf",
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    uploadedBy: {
      userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      role: {
        type: String,
        required: true,
      },
    },
    tags: {
      type: [String],
      default: [],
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

MedicalRecordSchema.index({ patientId: 1, createdAt: -1 });

export const MedicalRecord: Model<IMedicalRecord> = mongoose.model<IMedicalRecord>(
  "MedicalRecord",
  MedicalRecordSchema
);

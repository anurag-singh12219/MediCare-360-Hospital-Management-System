import mongoose, { Document, Model, Schema } from "mongoose";

export interface IConsent extends Document {
  _id: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  grantedToDoctorId?: mongoose.Types.ObjectId | null;
  accessCode?: string | null;
  recordIds: mongoose.Types.ObjectId[];
  expiresAt: Date;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ConsentSchema = new Schema<IConsent>(
  {
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    grantedToDoctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      default: null,
      index: true,
    },
    accessCode: {
      type: String,
      default: null,
      unique: true,
      sparse: true,
      trim: true,
    },
    recordIds: {
      type: [Schema.Types.ObjectId],
      ref: "MedicalRecord",
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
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

ConsentSchema.index({ patientId: 1, grantedToDoctorId: 1, revokedAt: 1, expiresAt: 1 });
ConsentSchema.index({ accessCode: 1, revokedAt: 1, expiresAt: 1 });

export const Consent: Model<IConsent> = mongoose.model<IConsent>("Consent", ConsentSchema);

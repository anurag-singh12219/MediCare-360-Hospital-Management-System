import mongoose, { Document, Model, Schema } from "mongoose";

export interface ISystemSettings extends Document {
  clinicName: string;
  clinicAddress: string;
  emergencyPhone: string;
  defaultSlotDurationMin: number;
  gstPercentage: number;
  cancellationRefundCutoffHours: number;
}

const SystemSettingsSchema = new Schema<ISystemSettings>(
  {
    clinicName: {
      type: String,
      default: "MediCare 360 Super Specialty Hospital",
    },
    clinicAddress: {
      type: String,
      default: "Sector 62, Institutional Area, Noida, UP - 201309",
    },
    emergencyPhone: {
      type: String,
      default: "+91 1800-360-9999",
    },
    defaultSlotDurationMin: {
      type: Number,
      default: 15,
    },
    gstPercentage: {
      type: Number,
      default: 18,
    },
    cancellationRefundCutoffHours: {
      type: Number,
      default: 24,
    },
  },
  { timestamps: true }
);

export const SystemSettingsModel: Model<ISystemSettings> = mongoose.model<ISystemSettings>(
  "SystemSettings",
  SystemSettingsSchema
);

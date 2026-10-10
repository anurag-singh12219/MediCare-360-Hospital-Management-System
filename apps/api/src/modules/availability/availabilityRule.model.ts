import mongoose, { Document, Model, Schema } from "mongoose";

export interface IAvailabilityRule extends Document {
  _id: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  weekday: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  startTime: string; // HH:mm (Asia/Kolkata)
  endTime: string; // HH:mm (Asia/Kolkata)
  mode: "IN_PERSON" | "TELE";
  createdAt: Date;
  updatedAt: Date;
}

const AvailabilityRuleSchema = new Schema<IAvailabilityRule>(
  {
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    weekday: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
      index: true,
    },
    startTime: {
      type: String,
      required: true,
      trim: true,
    },
    endTime: {
      type: String,
      required: true,
      trim: true,
    },
    mode: {
      type: String,
      enum: ["IN_PERSON", "TELE"],
      default: "IN_PERSON",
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

AvailabilityRuleSchema.index({ doctorId: 1, weekday: 1 });

export const AvailabilityRule: Model<IAvailabilityRule> = mongoose.model<IAvailabilityRule>(
  "AvailabilityRule",
  AvailabilityRuleSchema
);

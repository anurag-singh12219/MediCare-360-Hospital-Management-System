import mongoose, { Document, Model, Schema } from "mongoose";

export interface IWaitlist extends Document {
  _id: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  status: "ACTIVE" | "NOTIFIED" | "BOOKED" | "EXPIRED";
  notifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const WaitlistSchema = new Schema<IWaitlist>(
  {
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
    date: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "NOTIFIED", "BOOKED", "EXPIRED"],
      default: "ACTIVE",
      index: true,
    },
    notifiedAt: {
      type: Date,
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

WaitlistSchema.index({ doctorId: 1, date: 1, status: 1 });

export const Waitlist: Model<IWaitlist> = mongoose.model<IWaitlist>("Waitlist", WaitlistSchema);

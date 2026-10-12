import mongoose, { Document, Model, Schema } from "mongoose";

export interface IQueueTicket extends Document {
  _id: mongoose.Types.ObjectId;
  appointmentId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  tokenNumber: number;
  status: "WAITING" | "CALLED" | "IN_CONSULT" | "DONE" | "SKIPPED";
  calledAt?: Date | null;
  startedAt?: Date | null;
  finishedAt?: Date | null;
  durationMinutes?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const QueueTicketSchema = new Schema<IQueueTicket>(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      index: true,
    },
    tokenNumber: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ["WAITING", "CALLED", "IN_CONSULT", "DONE", "SKIPPED"],
      default: "WAITING",
      index: true,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    durationMinutes: {
      type: Number,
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

QueueTicketSchema.index({ doctorId: 1, date: 1, tokenNumber: 1 }, { unique: true });
QueueTicketSchema.index({ doctorId: 1, date: 1, status: 1, tokenNumber: 1 });
QueueTicketSchema.index({ status: 1, createdAt: 1, doctorId: 1 });
QueueTicketSchema.index({ status: 1, calledAt: 1, finishedAt: 1 });

export const QueueTicket: Model<IQueueTicket> = mongoose.model<IQueueTicket>(
  "QueueTicket",
  QueueTicketSchema
);

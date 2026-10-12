import mongoose, { Document, Model, Schema } from "mongoose";
import { AppointmentStatus, AppointmentType, AppointmentSource } from "@medicare360/shared";

export interface IAppointment extends Document {
  _id: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  type: AppointmentType;
  packageId?: mongoose.Types.ObjectId | null;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  source: AppointmentSource;
  holdExpiresAt?: Date | null;
  parentAppointmentId?: mongoose.Types.ObjectId | null;
  cancellationReason?: string | null;
  cancelledAt?: Date | null;
  rescheduledToAppointmentId?: mongoose.Types.ObjectId | null;
  noShowRisk?: number | null;
  fee?: number | null;
  paymentStatus?: string | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AppointmentSchema = new Schema<IAppointment>(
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
    type: {
      type: String,
      enum: Object.values(AppointmentType),
      default: AppointmentType.CONSULT,
      required: true,
    },
    packageId: {
      type: Schema.Types.ObjectId,
      ref: "Package",
      default: null,
    },
    startAt: {
      type: Date,
      required: true,
      index: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(AppointmentStatus),
      default: AppointmentStatus.HELD,
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: Object.values(AppointmentSource),
      default: AppointmentSource.ONLINE,
      required: true,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    parentAppointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
    },
    cancellationReason: {
      type: String,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    rescheduledToAppointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
    },
    noShowRisk: {
      type: Number,
      default: null,
    },
    fee: {
      type: Number,
      default: null,
    },
    paymentStatus: {
      type: String,
      default: "PENDING",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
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

/**
 * Partial Unique Index:
 * Enforces that a doctor can only have ONE active appointment (HELD, BOOKED, CHECKED_IN, IN_CONSULT)
 * at any given startAt timestamp.
 * Cancelled, Rescheduled, Completed, or No-Show appointments are excluded from the uniqueness constraint.
 */
AppointmentSchema.index(
  { doctorId: 1, startAt: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [
          AppointmentStatus.HELD,
          AppointmentStatus.BOOKED,
          AppointmentStatus.CHECKED_IN,
          AppointmentStatus.IN_CONSULT,
        ],
      },
    },
  }
);

// Compound indexes for analytics aggregation pipelines and no-show heuristic queries
AppointmentSchema.index({ status: 1, startAt: 1, doctorId: 1 });
AppointmentSchema.index({ patientId: 1, status: 1 });
AppointmentSchema.index({ startAt: 1, status: 1 });

export const Appointment: Model<IAppointment> = mongoose.model<IAppointment>(
  "Appointment",
  AppointmentSchema
);

import mongoose, { Document, Model, Schema } from "mongoose";
import { PaymentStatus, PaymentProviderType } from "@medicare360/shared";

export interface IPayment extends Document {
  _id: mongoose.Types.ObjectId;
  appointmentId?: mongoose.Types.ObjectId | null;
  patientId: mongoose.Types.ObjectId;
  amount: number; // in INR
  currency: string;
  provider: PaymentProviderType;
  status: PaymentStatus;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
  refundAmount?: number | null;
  refundId?: string | null;
  refundReason?: string | null;
  refundedAt?: Date | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "INR",
      uppercase: true,
    },
    provider: {
      type: String,
      enum: Object.values(PaymentProviderType),
      default: PaymentProviderType.RAZORPAY,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.PENDING,
      required: true,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      default: null,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
    },
    razorpaySignature: {
      type: String,
      default: null,
    },
    refundAmount: {
      type: Number,
      default: null,
    },
    refundId: {
      type: String,
      default: null,
    },
    refundReason: {
      type: String,
      default: null,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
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

PaymentSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { razorpayPaymentId: { $type: "string" } },
  }
);

export const Payment: Model<IPayment> = mongoose.model<IPayment>("Payment", PaymentSchema);

export interface IProcessedWebhook extends Document {
  _id: mongoose.Types.ObjectId;
  eventId: string;
  eventType: string;
  processedAt: Date;
}

const ProcessedWebhookSchema = new Schema<IProcessedWebhook>(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const ProcessedWebhook: Model<IProcessedWebhook> = mongoose.model<IProcessedWebhook>(
  "ProcessedWebhook",
  ProcessedWebhookSchema
);

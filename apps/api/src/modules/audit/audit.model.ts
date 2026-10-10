import mongoose, { Document, Model, Schema } from "mongoose";

export interface IAuditLog extends Document {
  actorId?: mongoose.Types.ObjectId | string | null;
  actorEmail?: string | null;
  role?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  diff?: unknown;
  at: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: {
      type: Schema.Types.Mixed,
      default: null,
      index: true,
    },
    actorEmail: {
      type: String,
      default: null,
      index: true,
    },
    role: {
      type: String,
      default: null,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    resourceType: {
      type: String,
      required: true,
      index: true,
    },
    resourceId: {
      type: String,
      default: null,
    },
    ip: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    diff: {
      type: Schema.Types.Mixed,
      default: null,
    },
    at: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
  }
);

export const AuditLog: Model<IAuditLog> = mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

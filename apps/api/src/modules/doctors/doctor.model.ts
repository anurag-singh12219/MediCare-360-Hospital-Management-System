import mongoose, { Document, Model, Schema } from "mongoose";

export interface IDoctor extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  departmentId: mongoose.Types.ObjectId;
  specialization: string;
  qualifications: string;
  experienceYears: number;
  consultationFee: number;
  languages: string[];
  bio: string;
  slotDurationMin: number;
  rating: {
    average: number;
    count: number;
  };
  imageUrl?: string | null;
  imagePublicId?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DoctorSchema = new Schema<IDoctor>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      required: true,
      index: true,
    },
    specialization: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    qualifications: {
      type: String,
      required: true,
      trim: true,
    },
    experienceYears: {
      type: Number,
      required: true,
      min: 0,
      default: 1,
    },
    consultationFee: {
      type: Number,
      required: true,
      min: 0,
      index: true,
    },
    languages: {
      type: [String],
      default: ["English", "Hindi"],
    },
    bio: {
      type: String,
      required: true,
      trim: true,
    },
    slotDurationMin: {
      type: Number,
      default: 30,
      min: 10,
      max: 120,
    },
    rating: {
      average: { type: Number, default: 4.8, min: 1, max: 5 },
      count: { type: Number, default: 0 },
    },
    imageUrl: {
      type: String,
      default: null,
    },
    imagePublicId: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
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

DoctorSchema.index({ departmentId: 1, isActive: 1 });
DoctorSchema.index({ consultationFee: 1, isActive: 1 });
DoctorSchema.index({ specialization: "text", bio: "text" });

export const Doctor: Model<IDoctor> = mongoose.model<IDoctor>("Doctor", DoctorSchema);

import { Doctor, IDoctor } from "./doctor.model.js";
import { User } from "../users/user.model.js";
import { Department } from "../departments/department.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { DoctorFilterQuery, UpdateDoctorProfileInput } from "@medicare360/shared";

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class DoctorService {
  static async getDoctors(query: DoctorFilterQuery): Promise<{
    doctors: IDoctor[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = { isActive: true };

    if (query.departmentId) {
      filter.departmentId = query.departmentId;
    }

    if (query.minFee !== undefined || query.maxFee !== undefined) {
      const feeFilter: Record<string, number> = {};
      if (query.minFee !== undefined) feeFilter.$gte = query.minFee;
      if (query.maxFee !== undefined) feeFilter.$lte = query.maxFee;
      filter.consultationFee = feeFilter;
    }

    if (query.minExperience !== undefined) {
      filter.experienceYears = { $gte: query.minExperience };
    }

    if (query.language) {
      filter.languages = { $regex: new RegExp(`^${escapeRegex(query.language)}$`, "i") };
    }

    // Safe search using text index or escaped prefix
    if (query.search && query.search.trim().length > 0) {
      const sanitized = escapeRegex(query.search.trim());
      // Match specialization, qualifications, or populated name
      const matchingUsers = await User.find({
        fullName: { $regex: new RegExp(sanitized, "i") },
      }).select("_id");

      const userIds = matchingUsers.map((u) => u._id);

      filter.$or = [
        { userId: { $in: userIds } },
        { specialization: { $regex: new RegExp(sanitized, "i") } },
        { qualifications: { $regex: new RegExp(sanitized, "i") } },
      ];
    }

    // Sort options
    let sort: Record<string, 1 | -1> = { "rating.average": -1 };
    if (query.sortBy === "fee_asc") sort = { consultationFee: 1 };
    else if (query.sortBy === "fee_desc") sort = { consultationFee: -1 };
    else if (query.sortBy === "experience_desc") sort = { experienceYears: -1 };
    else if (query.sortBy === "rating_desc") sort = { "rating.average": -1, "rating.count": -1 };

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [doctors, total] = await Promise.all([
      Doctor.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate("userId", "fullName email phone")
        .populate("departmentId", "name slug icon"),
      Doctor.countDocuments(filter),
    ]);

    return {
      doctors,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  static async getDoctorById(id: string): Promise<IDoctor> {
    const doctor = await Doctor.findById(id)
      .populate("userId", "fullName email phone")
      .populate("departmentId", "name slug description icon");

    if (!doctor || !doctor.isActive) {
      throw AppError.notFound("Doctor not found");
    }

    return doctor;
  }

  static async getDoctorByUserId(userId: string): Promise<IDoctor> {
    const doctor = await Doctor.findOne({ userId })
      .populate("userId", "fullName email phone")
      .populate("departmentId", "name slug description icon");

    if (!doctor) {
      throw AppError.notFound("Doctor profile not found for user");
    }

    return doctor;
  }

  static async updateDoctorProfile(
    doctorId: string,
    input: UpdateDoctorProfileInput
  ): Promise<IDoctor> {
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      throw AppError.notFound("Doctor not found");
    }

    if (input.consultationFee !== undefined) doctor.consultationFee = input.consultationFee;
    if (input.bio !== undefined) doctor.bio = input.bio;
    if (input.languages !== undefined) doctor.languages = input.languages;
    if (input.specialization !== undefined) doctor.specialization = input.specialization;
    if (input.qualifications !== undefined) doctor.qualifications = input.qualifications;
    if (input.experienceYears !== undefined) doctor.experienceYears = input.experienceYears;
    if (input.imageUrl !== undefined) doctor.imageUrl = input.imageUrl;

    await doctor.save();
    return doctor;
  }

  static async createDoctor(data: {
    userId: string;
    departmentId: string;
    specialization: string;
    qualifications: string;
    experienceYears: number;
    consultationFee: number;
    languages?: string[];
    bio: string;
    slotDurationMin?: number;
    imageUrl?: string;
  }): Promise<IDoctor> {
    const existing = await Doctor.findOne({ userId: data.userId });
    if (existing) {
      throw AppError.conflict("Doctor profile already exists for this user");
    }

    const dept = await Department.findById(data.departmentId);
    if (!dept) {
      throw AppError.notFound("Department not found");
    }

    const doctor = await Doctor.create({
      ...data,
      languages: data.languages || ["English", "Hindi"],
      slotDurationMin: data.slotDurationMin || 30,
      rating: { average: 4.8, count: 5 },
    });

    return doctor;
  }
}

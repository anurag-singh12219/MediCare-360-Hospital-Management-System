import slugify from "slugify";
import { Department, IDepartment } from "./department.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { CreateDepartmentInput, UpdateDepartmentInput } from "@medicare360/shared";

export class DepartmentService {
  static async getAll(onlyActive = true): Promise<IDepartment[]> {
    const filter = onlyActive ? { isActive: true } : {};
    return Department.find(filter).sort({ name: 1 });
  }

  static async getById(id: string): Promise<IDepartment> {
    const dept = await Department.findById(id);
    if (!dept) throw AppError.notFound("Department not found");
    return dept;
  }

  static async getBySlug(slug: string): Promise<IDepartment> {
    const dept = await Department.findOne({ slug: slug.toLowerCase() });
    if (!dept) throw AppError.notFound("Department not found");
    return dept;
  }

  static async create(input: CreateDepartmentInput): Promise<IDepartment> {
    const slug = slugify(input.name, { lower: true, strict: true });
    const existing = await Department.findOne({ slug });
    if (existing) {
      throw AppError.conflict("Department with this name/slug already exists");
    }

    return Department.create({
      name: input.name,
      slug,
      description: input.description,
      icon: input.icon || "Stethoscope",
      isActive: true,
    });
  }

  static async update(id: string, input: UpdateDepartmentInput): Promise<IDepartment> {
    const dept = await Department.findById(id);
    if (!dept) throw AppError.notFound("Department not found");

    if (input.name) {
      dept.name = input.name;
      dept.slug = slugify(input.name, { lower: true, strict: true });
    }
    if (input.description) dept.description = input.description;
    if (input.icon) dept.icon = input.icon;
    if (input.isActive !== undefined) dept.isActive = input.isActive;

    await dept.save();
    return dept;
  }
}

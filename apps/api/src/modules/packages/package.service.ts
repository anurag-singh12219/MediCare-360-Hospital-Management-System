import slugify from "slugify";
import { Package, IPackage } from "./package.model.js";
import { AppError } from "../../common/errors/AppError.js";
import { CreatePackageInput } from "@medicare360/shared";

export class PackageService {
  static async getAll(onlyActive = true): Promise<IPackage[]> {
    const filter = onlyActive ? { isActive: true } : {};
    return Package.find(filter).populate("departmentId", "name slug").sort({ price: 1 });
  }

  static async getById(id: string): Promise<IPackage> {
    const pkg = await Package.findById(id).populate("departmentId", "name slug description");
    if (!pkg) throw AppError.notFound("Health package not found");
    return pkg;
  }

  static async getBySlug(slug: string): Promise<IPackage> {
    const pkg = await Package.findOne({ slug: slug.toLowerCase() }).populate(
      "departmentId",
      "name slug description"
    );
    if (!pkg) throw AppError.notFound("Health package not found");
    return pkg;
  }

  static async create(input: CreatePackageInput): Promise<IPackage> {
    const slug = slugify(input.name, { lower: true, strict: true });
    const existing = await Package.findOne({ slug });
    if (existing) {
      throw AppError.conflict("Package with this name already exists");
    }

    return Package.create({
      ...input,
      slug,
      isActive: true,
    });
  }

  static async update(id: string, input: Partial<CreatePackageInput>): Promise<IPackage> {
    const pkg = await Package.findById(id);
    if (!pkg) throw AppError.notFound("Package not found");

    if (input.name) {
      pkg.name = input.name;
      pkg.slug = slugify(input.name, { lower: true, strict: true });
    }
    if (input.description) pkg.description = input.description;
    if (input.price !== undefined) pkg.price = input.price;
    if (input.instructions) pkg.instructions = input.instructions;
    if (input.imageUrl !== undefined) pkg.imageUrl = input.imageUrl;

    await pkg.save();
    return pkg;
  }
}

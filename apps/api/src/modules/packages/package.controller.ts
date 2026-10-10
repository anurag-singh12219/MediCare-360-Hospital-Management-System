import { Request, Response, NextFunction } from "express";
import { PackageService } from "./package.service.js";

export class PackageController {
  static async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const packages = await PackageService.getAll(req.query.all !== "true");
      res.status(200).json({
        success: true,
        data: { packages },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const pkg = await PackageService.getById(req.params.id as string);
      res.status(200).json({
        success: true,
        data: { package: pkg },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getBySlug(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const pkg = await PackageService.getBySlug(req.params.slug as string);
      res.status(200).json({
        success: true,
        data: { package: pkg },
      });
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const pkg = await PackageService.create(req.body);
      res.status(201).json({
        success: true,
        data: { package: pkg },
      });
    } catch (error) {
      next(error);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const pkg = await PackageService.update(req.params.id as string, req.body);
      res.status(200).json({
        success: true,
        data: { package: pkg },
      });
    } catch (error) {
      next(error);
    }
  }
}

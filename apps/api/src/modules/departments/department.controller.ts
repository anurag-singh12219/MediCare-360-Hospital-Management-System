import { Request, Response, NextFunction } from "express";
import { DepartmentService } from "./department.service.js";

export class DepartmentController {
  static async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const departments = await DepartmentService.getAll(req.query.all !== "true");
      res.status(200).json({
        success: true,
        data: { departments },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const department = await DepartmentService.getById(req.params.id as string);
      res.status(200).json({
        success: true,
        data: { department },
      });
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const department = await DepartmentService.create(req.body);
      res.status(201).json({
        success: true,
        data: { department },
      });
    } catch (error) {
      next(error);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const department = await DepartmentService.update(req.params.id as string, req.body);
      res.status(200).json({
        success: true,
        data: { department },
      });
    } catch (error) {
      next(error);
    }
  }
}

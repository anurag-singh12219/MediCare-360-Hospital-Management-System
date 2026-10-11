import { Request, Response, NextFunction } from "express";
import { TriageService } from "./triage.service.js";
import { TriageInputSchema } from "@medicare360/shared";

export class TriageController {
  static async assess(req: Request, res: Response, next: NextFunction) {
    try {
      const input = TriageInputSchema.parse(req.body);
      const data = await TriageService.evaluate(input);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
}

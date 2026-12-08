import { Router, Request, Response, NextFunction } from "express";
import { WaitlistService } from "./waitlist.service.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { JoinWaitlistInputSchema, UserRole } from "@medicare360/shared";
import { AppError } from "../../common/errors/AppError.js";

const router: Router = Router();

router.post(
  "/",
  requireAuth,
  validate({ body: JoinWaitlistInputSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw AppError.unauthorized();
      const waitlist = await WaitlistService.joinWaitlist(req.user.userId, req.body);
      res.status(201).json({
        success: true,
        data: { waitlist },
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/doctor/:doctorId",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.RECEPTIONIST, UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { date } = req.query;
      if (!date || typeof date !== "string") {
        throw AppError.badRequest("Query parameter 'date' in YYYY-MM-DD format is required");
      }
      const waitlist = await WaitlistService.getDoctorWaitlist(req.params.doctorId as string, date);
      res.status(200).json({
        success: true,
        data: { waitlist },
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;

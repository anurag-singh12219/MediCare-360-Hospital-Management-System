import { Router } from "express";
import { AppointmentController } from "./appointment.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { bookingRateLimiter } from "../../common/middleware/rateLimit.js";
import {
  HoldSlotInputSchema,
  ConfirmOnlineBookingInputSchema,
  WalkinBookingInputSchema,
  CancelAppointmentInputSchema,
  RescheduleAppointmentInputSchema,
  UserRole,
} from "@medicare360/shared";

const router: Router = Router();

router.post(
  "/hold",
  bookingRateLimiter,
  requireAuth,
  validate({ body: HoldSlotInputSchema }),
  AppointmentController.holdSlot
);

router.post(
  "/confirm",
  requireAuth,
  validate({ body: ConfirmOnlineBookingInputSchema }),
  AppointmentController.confirmOnlineBooking
);

router.post("/:id/counter", requireAuth, AppointmentController.confirmPayAtCounter);

router.post(
  "/walkin",
  requireAuth,
  requireRole(UserRole.RECEPTIONIST, UserRole.ADMIN),
  validate({ body: WalkinBookingInputSchema }),
  AppointmentController.createWalkin
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.RECEPTIONIST, UserRole.ADMIN),
  AppointmentController.transitionStatus
);

router.post(
  "/:id/cancel",
  requireAuth,
  validate({ body: CancelAppointmentInputSchema }),
  AppointmentController.cancelAppointment
);

router.post(
  "/:id/reschedule",
  requireAuth,
  validate({ body: RescheduleAppointmentInputSchema }),
  AppointmentController.rescheduleAppointment
);

router.get("/", requireAuth, AppointmentController.getAppointments);
router.get("/:id", requireAuth, AppointmentController.getById);
router.get("/:id/teleconsult", requireAuth, AppointmentController.getTeleconsultRoom);

export default router;

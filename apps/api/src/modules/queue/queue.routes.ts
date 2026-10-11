import { Router } from "express";
import { QueueController } from "./queue.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { CheckInQueueInputSchema, CallNextTicketSchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

// Staff check-in (Receptionist, Doctor, Admin)
router.post(
  "/check-in",
  requireAuth,
  requireRole(UserRole.RECEPTIONIST, UserRole.DOCTOR, UserRole.ADMIN),
  validate({ body: CheckInQueueInputSchema }),
  QueueController.checkIn
);

// Call next ticket
router.post(
  "/call-next",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.RECEPTIONIST, UserRole.ADMIN),
  validate({ body: CallNextTicketSchema }),
  QueueController.callNext
);

// Doctor ticket state transitions
router.post(
  "/tickets/:id/start",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  QueueController.startConsultation
);

router.post(
  "/tickets/:id/finish",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  QueueController.finishConsultation
);

router.post(
  "/tickets/:id/skip",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  QueueController.skipTicket
);

router.post(
  "/tickets/:id/recall",
  requireAuth,
  requireRole(UserRole.DOCTOR),
  QueueController.recallTicket
);

// Board for doctor
router.get(
  "/doctor/:doctorId",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.RECEPTIONIST, UserRole.ADMIN),
  QueueController.getDoctorQueueBoard
);

// Department Lobby Board (Public & Display screen safe)
router.get("/department/:departmentId", QueueController.getDepartmentQueueBoard);

// Public-safe status query
router.get("/:appointmentId", QueueController.getLiveQueueStatus);

export default router;

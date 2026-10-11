import { Router } from "express";
import { DoctorController } from "./doctor.controller.js";
import { AvailabilityController } from "../availability/availability.controller.js";
import { validate } from "../../common/middleware/validate.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import {
  DoctorFilterQuerySchema,
  UpdateDoctorProfileInputSchema,
  SetAvailabilityInputSchema,
  CreateLeaveInputSchema,
  UserRole,
} from "@medicare360/shared";

const router: Router = Router();

// Public doctor discovery
router.get("/", validate({ query: DoctorFilterQuerySchema }), DoctorController.getDoctors);
// Doctor Profile Self-Lookup
router.get("/me", requireAuth, requireRole(UserRole.DOCTOR), DoctorController.getDoctorMe);

router.get("/:id", DoctorController.getDoctorById);
router.get("/:id/slots", DoctorController.getDoctorSlots);
router.get("/:id/availability", AvailabilityController.getRules);
router.get("/:id/leaves", AvailabilityController.getLeaves);

// Doctor & Admin management
router.patch(
  "/:id",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.ADMIN),
  validate({ body: UpdateDoctorProfileInputSchema }),
  DoctorController.updateDoctorProfile
);

router.put(
  "/:id/availability",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.ADMIN),
  validate({ body: SetAvailabilityInputSchema }),
  AvailabilityController.setRules
);

router.post(
  "/:id/leaves",
  requireAuth,
  requireRole(UserRole.DOCTOR, UserRole.ADMIN),
  validate({ body: CreateLeaveInputSchema }),
  AvailabilityController.addLeave
);

router.post("/", requireAuth, requireRole(UserRole.ADMIN), DoctorController.createDoctor);

export default router;

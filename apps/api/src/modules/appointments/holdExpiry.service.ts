import { Appointment } from "./appointment.model.js";
import { AppointmentStatus } from "@medicare360/shared";
import { SlotService } from "../availability/slot.service.js";
import { logger } from "../../config/logger.js";

export class HoldExpiryService {
  /**
   * Scans and releases all slot holds that have exceeded their 5-minute expiry window.
   * Atomically transitions them to CANCELLED and invalidates the doctor slot cache.
   */
  static async sweepExpiredHolds(): Promise<number> {
    const now = new Date();
    const expiredHolds = await Appointment.find({
      status: AppointmentStatus.HELD,
      holdExpiresAt: { $lt: now },
    });

    if (expiredHolds.length === 0) {
      return 0;
    }

    let releasedCount = 0;
    for (const appt of expiredHolds) {
      appt.status = AppointmentStatus.CANCELLED;
      appt.cancellationReason = "Slot hold expired after 5 minutes without payment completion";
      appt.cancelledAt = now;
      await appt.save();

      // Proactively invalidate Redis slot cache for this doctor so the slot reappears
      await SlotService.invalidateDoctorSlots(appt.doctorId.toString());
      releasedCount++;
    }

    logger.info(`HoldExpiryService: Released ${releasedCount} expired slot holds.`);
    return releasedCount;
  }
}

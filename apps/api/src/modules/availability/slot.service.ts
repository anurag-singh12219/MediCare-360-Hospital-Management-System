import { Doctor } from "../doctors/doctor.model.js";
import { AvailabilityRule, IAvailabilityRule } from "./availabilityRule.model.js";
import { Leave, ILeave } from "./leave.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { CacheService } from "../../config/redis.js";
import { AppError } from "../../common/errors/AppError.js";
import { AppointmentStatus, getIstDayRangeUtc, Slot } from "@medicare360/shared";

const IST_OFFSET_MS = 330 * 60 * 1000; // +05:30 in ms

export class SlotService {
  /**
   * Generates available time slots for a doctor on a given date (Asia/Kolkata).
   * @param doctorId Doctor ID
   * @param dateStr Date in YYYY-MM-DD format
   * @param now Reference timestamp for testing past slots (defaults to Date.now())
   */
  static async getDoctorSlots(
    doctorId: string,
    dateStr: string,
    now: number = Date.now()
  ): Promise<Slot[]> {
    // 1. Validate date boundary (today <= date <= today + 30 days) in Asia/Kolkata
    const nowIst = new Date(Date.now() + IST_OFFSET_MS);
    const todayIstStr = `${nowIst.getUTCFullYear()}-${String(nowIst.getUTCMonth() + 1).padStart(2, "0")}-${String(nowIst.getUTCDate()).padStart(2, "0")}`;

    if (dateStr < todayIstStr) {
      throw AppError.badRequest("Date cannot be in the past");
    }

    const maxFutureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000 + IST_OFFSET_MS);
    const maxFutureStr = `${maxFutureDate.getUTCFullYear()}-${String(maxFutureDate.getUTCMonth() + 1).padStart(2, "0")}-${String(maxFutureDate.getUTCDate()).padStart(2, "0")}`;
    if (dateStr > maxFutureStr) {
      throw AppError.badRequest("Slots can only be booked up to 30 days in advance");
    }

    const cacheKey = `doctor:slots:${doctorId}:${dateStr}`;

    // 2. Check Redis cache
    const cached = await CacheService.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as Slot[];
      } catch {
        // Fall through on JSON parse error
      }
    }

    // 3. Validate doctor
    const doctor = await Doctor.findById(doctorId);
    if (!doctor || !doctor.isActive) {
      throw AppError.notFound("Doctor not found or inactive");
    }

    const { startUtc, endUtc } = getIstDayRangeUtc(dateStr);

    // 3. Determine weekday in Asia/Kolkata
    const [yStr, mStr, dStr] = dateStr.split("-");
    const year = parseInt(yStr ?? "", 10);
    const month = parseInt(mStr ?? "", 10);
    const day = parseInt(dStr ?? "", 10);

    // Date at 12:00 UTC on this day is 17:30 IST on the same day
    const istMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const weekday = istMidday.getUTCDay(); // 0 = Sun, ..., 6 = Sat

    // 4. Fetch availability rules for this weekday
    const rules: IAvailabilityRule[] = await AvailabilityRule.find({
      doctorId: doctor._id,
      weekday,
    }).sort({ startTime: 1 });

    if (rules.length === 0) {
      // Doctor does not work on this weekday
      await CacheService.set(cacheKey, JSON.stringify([]), 30);
      return [];
    }

    // 5. Fetch leaves overlapping this day
    const leaves: ILeave[] = await Leave.find({
      doctorId: doctor._id,
      fromDate: { $lte: endUtc },
      toDate: { $gte: startUtc },
    });

    // 6. Fetch active appointments overlapping this day
    const activeAppointments = await Appointment.find({
      doctorId: doctor._id,
      status: {
        $in: [
          AppointmentStatus.HELD,
          AppointmentStatus.BOOKED,
          AppointmentStatus.CHECKED_IN,
          AppointmentStatus.IN_CONSULT,
        ],
      },
      startAt: { $gte: startUtc, $lte: endUtc },
    });

    const slotDurationMs = (doctor.slotDurationMin || 30) * 60 * 1000;
    const slots: Slot[] = [];

    // 7. Generate slots from rules
    for (const rule of rules) {
      const [startHStr, startMStr] = rule.startTime.split(":");
      const [endHStr, endMStr] = rule.endTime.split(":");

      const startH = parseInt(startHStr ?? "0", 10);
      const startM = parseInt(startMStr ?? "0", 10);
      const endH = parseInt(endHStr ?? "0", 10);
      const endM = parseInt(endMStr ?? "0", 10);

      // Convert IST start and end times to UTC milliseconds
      const ruleStartUtcMs = Date.UTC(year, month - 1, day, startH, startM, 0, 0) - IST_OFFSET_MS;
      const ruleEndUtcMs = Date.UTC(year, month - 1, day, endH, endM, 0, 0) - IST_OFFSET_MS;

      let currentSlotStartMs = ruleStartUtcMs;

      while (currentSlotStartMs + slotDurationMs <= ruleEndUtcMs) {
        const currentSlotEndMs = currentSlotStartMs + slotDurationMs;
        const slotStartUtc = new Date(currentSlotStartMs);
        const slotEndUtc = new Date(currentSlotEndMs);

        // Filter out past slots
        if (currentSlotStartMs > now) {
          // Filter out slots overlapping with doctor leaves
          const isOnLeave = leaves.some(
            (leave) =>
              leave.fromDate.getTime() <= currentSlotStartMs &&
              leave.toDate.getTime() >= currentSlotEndMs
          );

          if (!isOnLeave) {
            // Check if slot has an active confirmed or non-expired held appointment
            const isSlotOccupied = activeAppointments.some((appt) => {
              if (
                appt.status === AppointmentStatus.HELD &&
                appt.holdExpiresAt &&
                appt.holdExpiresAt.getTime() < now
              ) {
                return false;
              }
              return appt.startAt.getTime() === currentSlotStartMs;
            });

            // Compute display time in IST (HH:mm)
            const istSlotTime = new Date(currentSlotStartMs + IST_OFFSET_MS);
            const displayH = String(istSlotTime.getUTCHours()).padStart(2, "0");
            const displayM = String(istSlotTime.getUTCMinutes()).padStart(2, "0");

            slots.push({
              doctorId: doctor._id.toString(),
              startAt: slotStartUtc.toISOString(),
              endAt: slotEndUtc.toISOString(),
              displayTimeIst: `${displayH}:${displayM}`,
              mode: rule.mode,
              available: !isSlotOccupied,
            });
          }
        }

        currentSlotStartMs += slotDurationMs;
      }
    }

    // 7. Cache computed slots in Redis for 30s
    await CacheService.set(cacheKey, JSON.stringify(slots), 30);

    return slots;
  }

  static async invalidateDoctorSlots(doctorId: string): Promise<void> {
    await CacheService.del(`doctor:slots:${doctorId}:*`);
  }
}

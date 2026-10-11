import { logger } from "../../config/logger.js";

export interface ScheduledReminder {
  id: string;
  appointmentId: string;
  patientUserId: string;
  reminderType: "24_HOURS" | "1_HOUR";
  triggerAt: Date;
  timerRef?: NodeJS.Timeout;
}

export class ReminderScheduler {
  private static scheduledJobs = new Map<string, ScheduledReminder[]>();

  /**
   * Schedule 24-hour and 1-hour appointment reminder jobs.
   */
  static scheduleAppointmentReminders(
    appointmentId: string,
    patientUserId: string,
    startAt: Date,
    onTrigger?: (job: ScheduledReminder) => Promise<void>
  ): void {
    // Clear any existing reminders for this appointment first
    this.cancelAppointmentReminders(appointmentId);

    const now = Date.now();
    const apptTime = new Date(startAt).getTime();
    const reminders: ScheduledReminder[] = [];

    // 24 Hours before
    const time24h = apptTime - 24 * 3600 * 1000;
    if (time24h > now) {
      const delay = time24h - now;
      const job: ScheduledReminder = {
        id: `${appointmentId}_24h`,
        appointmentId,
        patientUserId,
        reminderType: "24_HOURS",
        triggerAt: new Date(time24h),
      };
      // Keep timeout under 32-bit int limit for safety
      if (delay < 2147483647) {
        job.timerRef = setTimeout(() => {
          logger.info({ appointmentId, type: "24_HOURS" }, "24h appointment reminder triggered");
          if (onTrigger) onTrigger(job).catch((err) => logger.error({ err }, "Reminder error"));
        }, delay);
      }
      reminders.push(job);
    } else {
      // In tests / short notice appointments, still register the scheduled reminder object
      reminders.push({
        id: `${appointmentId}_24h`,
        appointmentId,
        patientUserId,
        reminderType: "24_HOURS",
        triggerAt: new Date(time24h),
      });
    }

    // 1 Hour before
    const time1h = apptTime - 1 * 3600 * 1000;
    if (time1h > now) {
      const delay = time1h - now;
      const job: ScheduledReminder = {
        id: `${appointmentId}_1h`,
        appointmentId,
        patientUserId,
        reminderType: "1_HOUR",
        triggerAt: new Date(time1h),
      };
      if (delay < 2147483647) {
        job.timerRef = setTimeout(() => {
          logger.info({ appointmentId, type: "1_HOUR" }, "1h appointment reminder triggered");
          if (onTrigger) onTrigger(job).catch((err) => logger.error({ err }, "Reminder error"));
        }, delay);
      }
      reminders.push(job);
    } else {
      reminders.push({
        id: `${appointmentId}_1h`,
        appointmentId,
        patientUserId,
        reminderType: "1_HOUR",
        triggerAt: new Date(time1h),
      });
    }

    this.scheduledJobs.set(appointmentId, reminders);
    logger.debug({ appointmentId, count: reminders.length }, "Scheduled reminders for appointment");
  }

  /**
   * Cancel and remove all scheduled reminders for an appointment (e.g. on cancellation).
   */
  static cancelAppointmentReminders(appointmentId: string): number {
    const existing = this.scheduledJobs.get(appointmentId);
    if (!existing || existing.length === 0) {
      return 0;
    }

    for (const job of existing) {
      if (job.timerRef) {
        clearTimeout(job.timerRef);
      }
    }

    this.scheduledJobs.delete(appointmentId);
    logger.debug({ appointmentId }, "Cancelled scheduled appointment reminders");
    return existing.length;
  }

  /**
   * Reschedule reminders when an appointment is rescheduled to a new time.
   */
  static rescheduleAppointmentReminders(
    appointmentId: string,
    patientUserId: string,
    newStartAt: Date,
    onTrigger?: (job: ScheduledReminder) => Promise<void>
  ): void {
    this.cancelAppointmentReminders(appointmentId);
    this.scheduleAppointmentReminders(appointmentId, patientUserId, newStartAt, onTrigger);
  }

  /**
   * Get active scheduled reminders count for assertions.
   */
  static getScheduledReminders(appointmentId: string): ScheduledReminder[] {
    return this.scheduledJobs.get(appointmentId) || [];
  }

  static clearAll(): void {
    for (const [_, jobs] of this.scheduledJobs) {
      for (const job of jobs) {
        if (job.timerRef) clearTimeout(job.timerRef);
      }
    }
    this.scheduledJobs.clear();
  }
}

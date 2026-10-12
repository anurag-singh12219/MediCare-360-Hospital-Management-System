import mongoose from "mongoose";
import { Notification, INotification } from "./notification.model.js";
import { NotificationPreference, INotificationPreference } from "./preference.model.js";
import { ReminderScheduler } from "./reminder.scheduler.js";
import { smsProvider } from "./providers/sms.provider.js";
import { whatsAppProvider } from "./providers/whatsapp.provider.js";
import { Patient } from "../patients/patient.model.js";
import { User } from "../users/user.model.js";
import { broadcastToRoom } from "../../sockets/socket.server.js";
import { eventBus } from "../../common/events/eventBus.js";
import { logger } from "../../config/logger.js";
import { AppError } from "../../common/errors/AppError.js";
import { UpdateNotificationPreferencesInput } from "@medicare360/shared";

export class NotificationService {
  /**
   * Initializes eventBus subscriptions for domain events.
   */
  static init(): void {
    // 1. Appointment Booked
    eventBus.onEvent("appointment.booked", async (payload) => {
      try {
        const patient = await Patient.findById(payload.patientId);
        if (!patient) return;

        // Schedule delayed reminders (24h and 1h)
        ReminderScheduler.scheduleAppointmentReminders(
          payload.appointmentId,
          patient.userId.toString(),
          payload.startAt,
          async (reminder) => {
            await this.sendNotification({
              userId: reminder.patientUserId,
              channel: "IN_APP",
              template: "APPOINTMENT_REMINDER",
              title: "Upcoming Appointment Reminder",
              message: `You have an appointment coming up at ${new Date(payload.startAt).toLocaleString()}`,
              payload: { appointmentId: payload.appointmentId, type: reminder.reminderType },
            });
          }
        );

        // Send booking confirmation notification
        await this.sendNotification({
          userId: patient.userId.toString(),
          channel: "IN_APP",
          template: "BOOKING_CONFIRMATION",
          title: "Appointment Confirmed",
          message: `Your appointment on ${new Date(payload.startAt).toLocaleString()} has been confirmed.`,
          payload: { appointmentId: payload.appointmentId },
        });
      } catch (err) {
        logger.error({ err }, "Error handling appointment.booked event in NotificationService");
      }
    });

    // 2. Appointment Cancelled
    eventBus.onEvent("appointment.cancelled", async (payload) => {
      try {
        // Cancel scheduled reminders
        ReminderScheduler.cancelAppointmentReminders(payload.appointmentId);

        const patient = await Patient.findById(payload.patientId);
        if (!patient) return;

        await this.sendNotification({
          userId: patient.userId.toString(),
          channel: "IN_APP",
          template: "APPOINTMENT_CANCELLED",
          title: "Appointment Cancelled",
          message: `Your appointment has been cancelled.${payload.reason ? ` Reason: ${payload.reason}` : ""}`,
          payload: { appointmentId: payload.appointmentId },
        });
      } catch (err) {
        logger.error({ err }, "Error handling appointment.cancelled event");
      }
    });

    // 3. Appointment Rescheduled
    eventBus.onEvent("appointment.rescheduled", async (payload) => {
      try {
        const patient = await Patient.findById(payload.patientId);
        if (!patient) return;

        // Reschedule reminders
        ReminderScheduler.rescheduleAppointmentReminders(
          payload.appointmentId,
          patient.userId.toString(),
          payload.newStartAt,
          async (reminder) => {
            await this.sendNotification({
              userId: reminder.patientUserId,
              channel: "IN_APP",
              template: "APPOINTMENT_REMINDER",
              title: "Upcoming Appointment Reminder",
              message: `You have an appointment coming up at ${new Date(payload.newStartAt).toLocaleString()}`,
              payload: { appointmentId: payload.appointmentId, type: reminder.reminderType },
            });
          }
        );

        await this.sendNotification({
          userId: patient.userId.toString(),
          channel: "IN_APP",
          template: "APPOINTMENT_RESCHEDULED",
          title: "Appointment Rescheduled",
          message: `Your appointment has been moved to ${new Date(payload.newStartAt).toLocaleString()}.`,
          payload: { appointmentId: payload.appointmentId, newStartAt: payload.newStartAt },
        });
      } catch (err) {
        logger.error({ err }, "Error handling appointment.rescheduled event");
      }
    });

    // 4. Queue Called
    eventBus.onEvent("queue.called", async (payload) => {
      try {
        const patient = await Patient.findById(payload.patientId);
        if (!patient) return;

        await this.sendNotification({
          userId: patient.userId.toString(),
          channel: "IN_APP",
          template: "QUEUE_CALLED",
          title: "Token Called",
          message: `Your token #${payload.tokenNumber} has been called for consultation. Please proceed to the doctor's room.`,
          payload: { ticketId: payload.ticketId, tokenNumber: payload.tokenNumber },
        });
      } catch (err) {
        logger.error({ err }, "Error handling queue.called event");
      }
    });

    // 5. You are Next
    eventBus.onEvent("queue.you_are_next", async (payload) => {
      try {
        const patient = await Patient.findById(payload.patientId);
        if (!patient) return;

        await this.sendNotification({
          userId: patient.userId.toString(),
          channel: "IN_APP",
          template: "YOU_ARE_NEXT",
          title: "Your Turn is Near",
          message: `Token #${payload.tokenNumber}: You are next in line! Please wait near the consultation room.`,
          payload: { appointmentId: payload.appointmentId, tokenNumber: payload.tokenNumber },
        });
      } catch (err) {
        logger.error({ err }, "Error handling queue.you_are_next event");
      }
    });
  }

  /**
   * Send notification through specified channel after checking user preferences.
   */
  static async sendNotification(params: {
    userId: string;
    channel: "IN_APP" | "EMAIL" | "SMS" | "WHATSAPP";
    template: string;
    title: string;
    message: string;
    payload?: Record<string, unknown>;
  }): Promise<INotification | null> {
    const preferences = await this.getPreferences(params.userId);

    // Channel check against preferences
    if (params.channel === "IN_APP" && !preferences.inApp) return null;
    if (params.channel === "EMAIL" && !preferences.email) return null;
    if (params.channel === "SMS" && !preferences.sms) return null;
    if (params.channel === "WHATSAPP" && !preferences.whatsapp) return null;

    const user = await User.findById(params.userId);

    // Create DB notification record
    const notification = await Notification.create({
      userId: new mongoose.Types.ObjectId(params.userId),
      channel: params.channel,
      template: params.template,
      title: params.title,
      message: params.message,
      payload: params.payload || {},
      status: "SENT",
    });

    // Real-time dispatch via Socket.IO
    if (params.channel === "IN_APP") {
      broadcastToRoom(`user:${params.userId}`, "notification:received", notification);
    } else if (params.channel === "SMS" && user?.phone) {
      await smsProvider.sendSms(user.phone, params.message);
    } else if (params.channel === "WHATSAPP" && user?.phone) {
      await whatsAppProvider.sendWhatsApp(user.phone, params.template, params.payload || {});
    }

    return notification;
  }

  static async getNotifications(
    userId: string,
    page = 1,
    limit = 20
  ): Promise<{ notifications: INotification[]; total: number }> {
    const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
    const [notifications, total] = await Promise.all([
      Notification.find({ userId: new mongoose.Types.ObjectId(userId) })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments({ userId: new mongoose.Types.ObjectId(userId) }),
    ]);

    return { notifications, total };
  }

  static async getUnreadCount(userId: string): Promise<number> {
    return Notification.countDocuments({
      userId: new mongoose.Types.ObjectId(userId),
      readAt: null,
    });
  }

  static async markAsRead(notificationId: string, userId: string): Promise<INotification> {
    const notification = await Notification.findOne({
      _id: notificationId,
      userId: new mongoose.Types.ObjectId(userId),
    });

    if (!notification) {
      throw AppError.notFound("Notification not found");
    }

    notification.readAt = new Date();
    await notification.save();
    return notification;
  }

  static async markAllAsRead(userId: string): Promise<number> {
    const result = await Notification.updateMany(
      { userId: new mongoose.Types.ObjectId(userId), readAt: null },
      { $set: { readAt: new Date() } }
    );
    return result.modifiedCount;
  }

  static async getPreferences(userId: string): Promise<INotificationPreference> {
    const pref = await NotificationPreference.findOneAndUpdate(
      {
        userId: new mongoose.Types.ObjectId(userId),
      },
      {
        $setOnInsert: {
          userId: new mongoose.Types.ObjectId(userId),
          email: true,
          inApp: true,
          sms: true,
          whatsapp: true,
        },
      },
      {
        new: true,
        upsert: true,
      }
    );

    return pref!;
  }

  static async updatePreferences(
    userId: string,
    input: UpdateNotificationPreferencesInput
  ): Promise<INotificationPreference> {
    const pref = await this.getPreferences(userId);

    if (input.email !== undefined) pref.email = input.email;
    if (input.inApp !== undefined) pref.inApp = input.inApp;
    if (input.sms !== undefined) pref.sms = input.sms;
    if (input.whatsapp !== undefined) pref.whatsapp = input.whatsapp;

    await pref.save();
    return pref;
  }
}

// Automatically subscribe notification handlers on startup
NotificationService.init();

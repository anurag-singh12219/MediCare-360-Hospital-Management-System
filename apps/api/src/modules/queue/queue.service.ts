import mongoose from "mongoose";
import { QueueTicket, IQueueTicket } from "./queueTicket.model.js";
import { Appointment } from "../appointments/appointment.model.js";
import { Doctor } from "../doctors/doctor.model.js";
import { Department } from "../departments/department.model.js";
import { CounterService } from "../counters/counter.service.js";
import { AppError } from "../../common/errors/AppError.js";
import { eventBus } from "../../common/events/eventBus.js";
import { PublicQueueStatus } from "@medicare360/shared";

export class QueueService {
  /**
   * Check in a patient for an appointment, issuing the next atomic token number.
   */
  static async checkIn(appointmentId: string, _actorUserId: string): Promise<IQueueTicket> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      throw AppError.notFound("Appointment not found");
    }

    if (appointment.status === "CHECKED_IN" || appointment.status === "IN_CONSULT") {
      const existing = await QueueTicket.findOne({ appointmentId: appointment._id });
      if (existing) return existing;
    }

    if (appointment.status !== "BOOKED") {
      throw AppError.badRequest(`Cannot check in an appointment with status ${appointment.status}`);
    }

    const dateStr = new Date(appointment.startAt).toISOString().split("T")[0]!;
    const counterKey = `queue_${appointment.doctorId.toString()}_${dateStr}`;
    const tokenNumber = await CounterService.getNextSequence(counterKey);

    const ticket = await QueueTicket.create({
      appointmentId: appointment._id,
      doctorId: appointment.doctorId,
      patientId: appointment.patientId,
      date: dateStr,
      tokenNumber,
      status: "WAITING",
    });

    appointment.status = "CHECKED_IN";
    await appointment.save();

    eventBus.emitEvent("queue.checked_in", {
      ticketId: ticket._id.toString(),
      appointmentId: appointment._id.toString(),
      doctorId: appointment.doctorId.toString(),
      patientId: appointment.patientId.toString(),
      tokenNumber,
      date: dateStr,
    });

    return ticket;
  }

  /**
   * Call the next waiting ticket for the doctor's queue.
   */
  static async callNext(doctorId: string, _doctorUserId: string): Promise<IQueueTicket | null> {
    const todayStr = new Date().toISOString().split("T")[0]!;

    const nextTicket = await QueueTicket.findOneAndUpdate(
      {
        doctorId,
        date: todayStr,
        status: "WAITING",
      },
      {
        $set: {
          status: "CALLED",
          calledAt: new Date(),
        },
      },
      {
        sort: { tokenNumber: 1 },
        new: true,
      }
    );

    if (!nextTicket) {
      return null;
    }

    eventBus.emitEvent("queue.called", {
      ticketId: nextTicket._id.toString(),
      appointmentId: nextTicket.appointmentId.toString(),
      doctorId: nextTicket.doctorId.toString(),
      patientId: nextTicket.patientId.toString(),
      tokenNumber: nextTicket.tokenNumber,
      date: nextTicket.date,
    });

    // Check if another waiting ticket has reached position 2 (meaning they are next)
    const upcomingTicket = await QueueTicket.findOne({
      doctorId,
      date: todayStr,
      status: "WAITING",
      tokenNumber: { $gt: nextTicket.tokenNumber },
    }).sort({ tokenNumber: 1 });

    if (upcomingTicket) {
      eventBus.emitEvent("queue.you_are_next", {
        appointmentId: upcomingTicket.appointmentId.toString(),
        patientId: upcomingTicket.patientId.toString(),
        doctorId: upcomingTicket.doctorId.toString(),
        tokenNumber: upcomingTicket.tokenNumber,
      });
    }

    return nextTicket;
  }

  /**
   * Start consultation for a called ticket.
   */
  static async startConsultation(ticketId: string, _doctorUserId: string): Promise<IQueueTicket> {
    const ticket = await QueueTicket.findById(ticketId);
    if (!ticket) {
      throw AppError.notFound("Queue ticket not found");
    }

    ticket.status = "IN_CONSULT";
    ticket.startedAt = new Date();
    await ticket.save();

    await Appointment.findByIdAndUpdate(ticket.appointmentId, {
      status: "IN_CONSULT",
    });

    eventBus.emitEvent("queue.started", {
      ticketId: ticket._id.toString(),
      appointmentId: ticket.appointmentId.toString(),
      doctorId: ticket.doctorId.toString(),
      tokenNumber: ticket.tokenNumber,
      date: ticket.date,
    });

    return ticket;
  }

  /**
   * Complete consultation, calculate duration, and update rolling average.
   */
  static async finishConsultation(ticketId: string, _doctorUserId: string): Promise<IQueueTicket> {
    const ticket = await QueueTicket.findById(ticketId);
    if (!ticket) {
      throw AppError.notFound("Queue ticket not found");
    }

    ticket.status = "DONE";
    ticket.finishedAt = new Date();
    const startTime = ticket.startedAt || ticket.calledAt || ticket.createdAt;
    ticket.durationMinutes = Math.max(
      1,
      Math.round((ticket.finishedAt.getTime() - startTime.getTime()) / 60000)
    );
    await ticket.save();

    await Appointment.findByIdAndUpdate(ticket.appointmentId, {
      status: "COMPLETED",
    });

    eventBus.emitEvent("queue.finished", {
      ticketId: ticket._id.toString(),
      appointmentId: ticket.appointmentId.toString(),
      doctorId: ticket.doctorId.toString(),
      tokenNumber: ticket.tokenNumber,
      durationMinutes: ticket.durationMinutes,
      date: ticket.date,
    });

    return ticket;
  }

  /**
   * Skip a called or waiting patient.
   */
  static async skipTicket(ticketId: string, _doctorUserId: string): Promise<IQueueTicket> {
    const ticket = await QueueTicket.findById(ticketId);
    if (!ticket) {
      throw AppError.notFound("Queue ticket not found");
    }

    ticket.status = "SKIPPED";
    await ticket.save();

    eventBus.emitEvent("queue.skipped", {
      ticketId: ticket._id.toString(),
      appointmentId: ticket.appointmentId.toString(),
      doctorId: ticket.doctorId.toString(),
      tokenNumber: ticket.tokenNumber,
      date: ticket.date,
    });

    return ticket;
  }

  /**
   * Recall a skipped ticket back to CALLED status.
   */
  static async recallTicket(ticketId: string, _doctorUserId: string): Promise<IQueueTicket> {
    const ticket = await QueueTicket.findById(ticketId);
    if (!ticket) {
      throw AppError.notFound("Queue ticket not found");
    }

    ticket.status = "CALLED";
    ticket.calledAt = new Date();
    await ticket.save();

    eventBus.emitEvent("queue.called", {
      ticketId: ticket._id.toString(),
      appointmentId: ticket.appointmentId.toString(),
      doctorId: ticket.doctorId.toString(),
      patientId: ticket.patientId.toString(),
      tokenNumber: ticket.tokenNumber,
      date: ticket.date,
    });

    return ticket;
  }

  /**
   * Fetch today's queue board for a doctor.
   */
  static async getDoctorQueueBoard(doctorId: string, dateStr?: string) {
    const date = dateStr || new Date().toISOString().split("T")[0]!;
    return QueueTicket.find({ doctorId, date })
      .populate({
        path: "patientId",
        populate: { path: "userId", select: "fullName email phone" },
      })
      .populate("appointmentId")
      .sort({ tokenNumber: 1 });
  }

  /**
   * Compute rolling average duration of doctor's last 20 consultations.
   */
  static async getRollingAverageDurationMinutes(doctorId: string): Promise<number> {
    const pastCompleted = await QueueTicket.find({
      doctorId,
      status: "DONE",
      durationMinutes: { $gt: 0 },
    })
      .sort({ finishedAt: -1 })
      .limit(20);

    if (pastCompleted.length >= 3) {
      const sum = pastCompleted.reduce((acc, t) => acc + (t.durationMinutes || 15), 0);
      return Math.round(sum / pastCompleted.length);
    }

    const doctor = await Doctor.findById(doctorId);
    return doctor?.slotDurationMin || 15;
  }

  /**
   * Public-safe queue status & ETA lookup for a patient's appointment.
   */
  static async getLiveQueueStatus(appointmentId: string): Promise<PublicQueueStatus> {
    const appointment = await Appointment.findById(appointmentId).populate<{
      userId?: { fullName?: string };
      departmentId?: { name?: string };
    }>({
      path: "doctorId",
      populate: [
        { path: "userId", select: "fullName" },
        { path: "departmentId", select: "name" },
      ],
    });

    if (!appointment) {
      throw AppError.notFound("Appointment not found");
    }

    const doctor = appointment.doctorId as unknown as {
      _id: string;
      userId?: { fullName?: string };
      departmentId?: { name?: string };
    };

    const ticket = await QueueTicket.findOne({ appointmentId: appointment._id });
    if (!ticket) {
      return {
        appointmentId,
        tokenNumber: 0,
        status: "WAITING",
        positionAhead: 0,
        estimatedWaitMinutes: 0,
        doctorName: doctor?.userId?.fullName || "Doctor",
        departmentName: doctor?.departmentId?.name || "OPD",
      };
    }

    const positionAhead = await QueueTicket.countDocuments({
      doctorId: ticket.doctorId,
      date: ticket.date,
      status: { $in: ["WAITING", "CALLED"] },
      tokenNumber: { $lt: ticket.tokenNumber },
    });

    const avgDuration = await this.getRollingAverageDurationMinutes(ticket.doctorId.toString());
    const estimatedWaitMinutes = positionAhead * avgDuration;

    return {
      appointmentId,
      tokenNumber: ticket.tokenNumber,
      status: ticket.status,
      positionAhead,
      estimatedWaitMinutes,
      doctorName: doctor?.userId?.fullName || "Doctor",
      departmentName: doctor?.departmentId?.name || "OPD",
    };
  }

  /**
   * Fetch today's department-wide queue board for big-screen lobby displays.
   */
  static async getDepartmentQueueBoard(departmentIdentifier: string, dateStr?: string) {
    let department;
    if (mongoose.isValidObjectId(departmentIdentifier)) {
      department = await Department.findById(departmentIdentifier);
    }
    if (!department) {
      department = await Department.findOne({ slug: departmentIdentifier.toLowerCase() });
    }
    if (!department) {
      throw AppError.notFound("Department not found");
    }

    const todayStr = dateStr || new Date().toISOString().split("T")[0]!;
    const doctors = await Doctor.find({ departmentId: department._id, isActive: true })
      .populate("userId", "fullName")
      .sort({ experienceYears: -1 });

    const doctorQueues = await Promise.all(
      doctors.map(async (doc) => {
        const tickets = await QueueTicket.find({
          doctorId: doc._id,
          date: todayStr,
        }).sort({ tokenNumber: 1 });

        const servingTicket = tickets.find(
          (t) => t.status === "IN_CONSULT" || t.status === "CALLED"
        );
        const nextTickets = tickets.filter((t) => t.status === "WAITING");

        const user = doc.userId as unknown as { fullName?: string };

        return {
          doctorId: doc._id.toString(),
          doctorName: user?.fullName || "Doctor",
          specialization: doc.specialization,
          currentServingToken: servingTicket ? servingTicket.tokenNumber : null,
          servingStatus: servingTicket ? servingTicket.status : null,
          nextTokens: nextTickets.slice(0, 6).map((t) => t.tokenNumber),
          totalWaiting: nextTickets.length,
        };
      })
    );

    return {
      department: {
        id: department._id.toString(),
        name: department.name,
        slug: department.slug,
      },
      date: todayStr,
      doctors: doctorQueues,
    };
  }
}

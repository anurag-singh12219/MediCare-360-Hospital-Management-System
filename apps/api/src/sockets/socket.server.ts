import { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { getRedisClient } from "../config/redis.js";
import { verifyAccessToken, AccessTokenPayload } from "../modules/auth/token.util.js";
import { env, parseCorsOrigins } from "../config/env.js";
import { logger } from "../config/logger.js";
import { eventBus } from "../common/events/eventBus.js";
import { Appointment } from "../modules/appointments/appointment.model.js";
import { Doctor } from "../modules/doctors/doctor.model.js";
import { Patient } from "../modules/patients/patient.model.js";
import { UserRole, AppointmentType } from "@medicare360/shared";

export interface AuthenticatedSocket extends Socket {
  data: {
    user: AccessTokenPayload;
  };
}

let ioInstance: SocketIOServer | null = null;

export function getSocketIO(): SocketIOServer | null {
  return ioInstance;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: parseCorsOrigins(env.CORS_ORIGIN),
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  // Attach Redis adapter for horizontal scaling if in production
  if (env.NODE_ENV === "production") {
    try {
      const client = getRedisClient();
      if (client.status === "ready" || client.status === "connect") {
        const pubClient = client.duplicate();
        const subClient = client.duplicate();
        io.adapter(createAdapter(pubClient, subClient));
        logger.info("Socket.IO Redis adapter attached successfully");
      }
    } catch (err) {
      logger.warn(
        { err },
        "Could not initialize Socket.IO Redis adapter, falling back to memory adapter"
      );
    }
  }

  // Authentication Middleware
  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string) ||
        (socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "") as string);

      if (!token) {
        return next(new Error("Authentication error: Token required"));
      }

      const payload = verifyAccessToken(token);
      (socket as AuthenticatedSocket).data = { user: payload };
      next();
    } catch {
      return next(new Error("Authentication error: Invalid or expired token"));
    }
  });

  io.on("connection", (socketRaw: Socket) => {
    const socket = socketRaw as AuthenticatedSocket;
    const user = socket.data.user;

    logger.debug({ userId: user.userId, role: user.role }, "Socket client connected");

    // Auto-join personal room and staff rooms
    socket.join(`user:${user.userId}`);
    if (user.role === UserRole.ADMIN || user.role === UserRole.RECEPTIONIST) {
      socket.join("beds:live");
    }

    // Bed Board Live Room
    socket.on("bed:subscribe", () => {
      socket.join("beds:live");
      socket.emit("bed:subscribed", { success: true });
    });

    socket.on("bed:unsubscribe", () => {
      socket.leave("beds:live");
    });

    // WebRTC Teleconsultation Signalling
    socket.on("tele:join", async (data: { appointmentId: string }) => {
      try {
        if (!data?.appointmentId) {
          socket.emit("tele:error", { message: "Appointment ID is required" });
          return;
        }

        const appt = await Appointment.findById(data.appointmentId);
        if (!appt) {
          socket.emit("tele:error", { message: "Appointment not found" });
          return;
        }

        if (appt.type !== AppointmentType.TELE) {
          socket.emit("tele:error", {
            message: "Appointment is not scheduled for teleconsultation",
          });
          return;
        }

        let isAuthorized = false;
        if (user.role === UserRole.ADMIN) {
          isAuthorized = true;
        } else if (user.role === UserRole.DOCTOR) {
          const doc = await Doctor.findOne({ userId: user.userId });
          if (doc && appt.doctorId?.toString() === doc._id.toString()) {
            isAuthorized = true;
          }
        } else if (user.role === UserRole.PATIENT) {
          const pat = await Patient.findOne({ userId: user.userId });
          if (pat && appt.patientId?.toString() === pat._id.toString()) {
            isAuthorized = true;
          }
        }

        if (!isAuthorized) {
          socket.emit("tele:error", {
            message: "Unauthorized: You are not an assigned participant in this teleconsultation",
          });
          return;
        }

        const room = `tele:${data.appointmentId}`;
        socket.join(room);
        logger.info({ userId: user.userId, role: user.role, room }, "Joined teleconsultation room");

        // Notify existing peer that a participant joined
        socket.to(room).emit("tele:peer_joined", {
          userId: user.userId,
          role: user.role,
        });

        socket.emit("tele:joined", {
          appointmentId: data.appointmentId,
          role: user.role,
        });
      } catch (err) {
        logger.error({ err }, "Error joining teleconsultation room");
        socket.emit("tele:error", { message: "Internal signalling error" });
      }
    });

    socket.on("tele:offer", (data: { appointmentId: string; sdp: unknown }) => {
      if (data?.appointmentId && data?.sdp) {
        socket.to(`tele:${data.appointmentId}`).emit("tele:offer", {
          sdp: data.sdp,
          fromUserId: user.userId,
          fromRole: user.role,
        });
      }
    });

    socket.on("tele:answer", (data: { appointmentId: string; sdp: unknown }) => {
      if (data?.appointmentId && data?.sdp) {
        socket.to(`tele:${data.appointmentId}`).emit("tele:answer", {
          sdp: data.sdp,
          fromUserId: user.userId,
          fromRole: user.role,
        });
      }
    });

    socket.on("tele:ice_candidate", (data: { appointmentId: string; candidate: unknown }) => {
      if (data?.appointmentId && data?.candidate) {
        socket.to(`tele:${data.appointmentId}`).emit("tele:ice_candidate", {
          candidate: data.candidate,
          fromUserId: user.userId,
        });
      }
    });

    socket.on("tele:leave", (data: { appointmentId: string }) => {
      if (data?.appointmentId) {
        const room = `tele:${data.appointmentId}`;
        socket.leave(room);
        socket.to(room).emit("tele:peer_left", {
          userId: user.userId,
          role: user.role,
        });
      }
    });

    // Join doctor queue room
    socket.on(
      "queue:join",
      async (data: { doctorId?: string; date?: string; appointmentId?: string }) => {
        try {
          let joinedDoctor = false;
          let joinedAppointment = false;

          if (data?.doctorId && data?.date) {
            let canJoinDoctor = false;
            if (user.role === UserRole.ADMIN || user.role === UserRole.RECEPTIONIST) {
              canJoinDoctor = true;
            } else if (user.role === UserRole.DOCTOR) {
              const doc = await Doctor.findOne({ userId: user.userId });
              if (doc && doc._id.toString() === data.doctorId) {
                canJoinDoctor = true;
              }
            }
            if (canJoinDoctor) {
              const room = `doctor:${data.doctorId}:${data.date}`;
              socket.join(room);
              joinedDoctor = true;
              logger.debug({ socketId: socket.id, room }, "Joined doctor queue room");
            }
          }

          if (data?.appointmentId) {
            let canJoinAppointment = false;
            if (user.role === UserRole.ADMIN || user.role === UserRole.RECEPTIONIST) {
              canJoinAppointment = true;
            } else {
              const appt = await Appointment.findById(data.appointmentId);
              if (appt) {
                if (user.role === UserRole.DOCTOR) {
                  const doc = await Doctor.findOne({ userId: user.userId });
                  if (doc && appt.doctorId?.toString() === doc._id.toString()) {
                    canJoinAppointment = true;
                  }
                } else if (user.role === UserRole.PATIENT) {
                  const pat = await Patient.findOne({ userId: user.userId });
                  if (pat && appt.patientId?.toString() === pat._id.toString()) {
                    canJoinAppointment = true;
                  }
                }
              }
            }
            if (canJoinAppointment) {
              const room = `appointment:${data.appointmentId}`;
              socket.join(room);
              joinedAppointment = true;
              logger.debug({ socketId: socket.id, room }, "Joined appointment room");
            }
          }

          const requestedDoctor = Boolean(data?.doctorId && data?.date);
          const requestedAppointment = Boolean(data?.appointmentId);
          const success = Boolean(
            (!requestedDoctor || joinedDoctor) &&
            (!requestedAppointment || joinedAppointment) &&
            (requestedDoctor || requestedAppointment)
          );

          socket.emit("queue:joined", {
            success,
            joinedDoctor,
            joinedAppointment,
            ...data,
          });
        } catch (err) {
          logger.error({ err }, "Error in queue:join handler");
          socket.emit("queue:error", { message: "Internal queue join error" });
        }
      }
    );

    socket.on(
      "queue:leave",
      (data: { doctorId?: string; date?: string; appointmentId?: string }) => {
        if (data?.doctorId && data?.date) {
          socket.leave(`doctor:${data.doctorId}:${data.date}`);
        }
        if (data?.appointmentId) {
          socket.leave(`appointment:${data.appointmentId}`);
        }
      }
    );

    socket.on("disconnect", (reason) => {
      logger.debug({ socketId: socket.id, reason }, "Socket client disconnected");
    });
  });

  // Listen to Domain Events on the EventBus and broadcast via Socket.IO
  eventBus.onEvent("queue.checked_in", (payload) => {
    io.to(`doctor:${payload.doctorId}:${payload.date}`).emit("queue:update", {
      type: "CHECKED_IN",
      ...payload,
    });
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "CHECKED_IN",
      ...payload,
    });
  });

  eventBus.onEvent("queue.called", (payload) => {
    io.to(`doctor:${payload.doctorId}:${payload.date}`).emit("queue:ticket_called", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_called", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "CALLED",
      ...payload,
    });
  });

  eventBus.onEvent("queue.started", (payload) => {
    io.to(`doctor:${payload.doctorId}:${payload.date}`).emit("queue:ticket_started", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_started", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "IN_CONSULT",
      ...payload,
    });
  });

  eventBus.onEvent("queue.finished", (payload) => {
    io.to(`doctor:${payload.doctorId}:${payload.date}`).emit("queue:ticket_finished", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_finished", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "DONE",
      ...payload,
    });
  });

  eventBus.onEvent("queue.skipped", (payload) => {
    io.to(`doctor:${payload.doctorId}:${payload.date}`).emit("queue:ticket_skipped", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_skipped", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "SKIPPED",
      ...payload,
    });
  });

  ioInstance = io;
  return io;
}

export function broadcastToRoom(room: string, event: string, data: unknown): void {
  if (ioInstance) {
    ioInstance.to(room).emit(event, data);
  }
}

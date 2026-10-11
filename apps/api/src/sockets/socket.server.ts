import { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { getRedisClient } from "../config/redis.js";
import { verifyAccessToken, AccessTokenPayload } from "../modules/auth/token.util.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { eventBus } from "../common/events/eventBus.js";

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
      origin: env.CORS_ORIGIN,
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

    // Auto-join personal room
    socket.join(`user:${user.userId}`);

    // Join doctor queue room
    socket.on(
      "queue:join",
      (data: { doctorId?: string; date?: string; appointmentId?: string }) => {
        if (data?.doctorId && data?.date) {
          const room = `doctor:${data.doctorId}:${data.date}`;
          socket.join(room);
          logger.debug({ socketId: socket.id, room }, "Joined doctor queue room");
        }
        if (data?.appointmentId) {
          const room = `appointment:${data.appointmentId}`;
          socket.join(room);
          logger.debug({ socketId: socket.id, room }, "Joined appointment room");
        }
        socket.emit("queue:joined", { success: true, ...data });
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
    io.emit("queue:ticket_called", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "CALLED",
      ...payload,
    });
  });

  eventBus.onEvent("queue.started", (payload) => {
    io.emit("queue:ticket_started", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "IN_CONSULT",
      ...payload,
    });
  });

  eventBus.onEvent("queue.finished", (payload) => {
    io.emit("queue:ticket_finished", payload);
    io.to(`appointment:${payload.appointmentId}`).emit("queue:ticket_update", {
      type: "DONE",
      ...payload,
    });
  });

  eventBus.onEvent("queue.skipped", (payload) => {
    io.emit("queue:ticket_skipped", payload);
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

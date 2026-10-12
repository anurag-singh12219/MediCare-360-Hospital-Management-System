import { EventEmitter } from "node:events";

export interface DomainEvents {
  "appointment.booked": {
    appointmentId: string;
    patientId: string;
    doctorId: string;
    startAt: Date;
    patientEmail?: string;
  };
  "appointment.cancelled": {
    appointmentId: string;
    patientId: string;
    doctorId: string;
    reason?: string;
  };
  "appointment.rescheduled": {
    appointmentId: string;
    patientId: string;
    doctorId: string;
    oldStartAt: Date;
    newStartAt: Date;
  };
  "queue.checked_in": {
    ticketId: string;
    appointmentId: string;
    doctorId: string;
    patientId: string;
    tokenNumber: number;
    date: string;
  };
  "queue.called": {
    ticketId: string;
    appointmentId: string;
    doctorId: string;
    patientId: string;
    tokenNumber: number;
    date: string;
  };
  "queue.started": {
    ticketId: string;
    appointmentId: string;
    doctorId: string;
    tokenNumber: number;
    date: string;
  };
  "queue.finished": {
    ticketId: string;
    appointmentId: string;
    doctorId: string;
    tokenNumber: number;
    durationMinutes: number;
    date: string;
  };
  "queue.skipped": {
    ticketId: string;
    appointmentId: string;
    doctorId: string;
    tokenNumber: number;
    date: string;
  };
  "queue.you_are_next": {
    appointmentId: string;
    patientId: string;
    doctorId: string;
    tokenNumber: number;
  };
}

class TypedEventBus extends EventEmitter {
  emitEvent<K extends keyof DomainEvents>(event: K, payload: DomainEvents[K]): boolean {
    return this.emit(event, payload);
  }

  onEvent<K extends keyof DomainEvents>(
    event: K,
    listener: (payload: DomainEvents[K]) => void
  ): this {
    return this.on(event, listener);
  }
}

export const eventBus = new TypedEventBus();

export const UserRole = {
  PATIENT: "PATIENT",
  DOCTOR: "DOCTOR",
  RECEPTIONIST: "RECEPTIONIST",
  ADMIN: "ADMIN",
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const AppointmentStatus = {
  HELD: "HELD",
  BOOKED: "BOOKED",
  CHECKED_IN: "CHECKED_IN",
  IN_CONSULT: "IN_CONSULT",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  NO_SHOW: "NO_SHOW",
  RESCHEDULED: "RESCHEDULED",
} as const;
export type AppointmentStatus = (typeof AppointmentStatus)[keyof typeof AppointmentStatus];

export const AppointmentType = {
  CONSULT: "CONSULT",
  PACKAGE: "PACKAGE",
  TELE: "TELE",
  FOLLOWUP: "FOLLOWUP",
} as const;
export type AppointmentType = (typeof AppointmentType)[keyof typeof AppointmentType];

export const AppointmentSource = {
  ONLINE: "ONLINE",
  WALKIN: "WALKIN",
} as const;
export type AppointmentSource = (typeof AppointmentSource)[keyof typeof AppointmentSource];

export const QueueTicketStatus = {
  WAITING: "WAITING",
  CALLED: "CALLED",
  IN_CONSULT: "IN_CONSULT",
  DONE: "DONE",
  SKIPPED: "SKIPPED",
} as const;
export type QueueTicketStatus = (typeof QueueTicketStatus)[keyof typeof QueueTicketStatus];

export const PaymentStatus = {
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  REFUNDED: "REFUNDED",
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentProviderType = {
  RAZORPAY: "RAZORPAY",
  CASH: "CASH",
  FAKE: "FAKE",
  UPI: "UPI",
  CARD: "CARD",
  OFFLINE: "OFFLINE",
} as const;
export type PaymentProviderType = (typeof PaymentProviderType)[keyof typeof PaymentProviderType];

export const BedStatus = {
  FREE: "FREE",
  OCCUPIED: "OCCUPIED",
  CLEANING: "CLEANING",
} as const;
export type BedStatus = (typeof BedStatus)[keyof typeof BedStatus];

export const RecordType = {
  REPORT: "REPORT",
  SCAN: "SCAN",
  OTHER: "OTHER",
} as const;
export type RecordType = (typeof RecordType)[keyof typeof RecordType];

export const TriageUrgency = {
  EMERGENCY: "EMERGENCY",
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
} as const;
export type TriageUrgency = (typeof TriageUrgency)[keyof typeof TriageUrgency];

export const InvoiceStatus = {
  DRAFT: "DRAFT",
  ISSUED: "ISSUED",
  PAID: "PAID",
  CANCELLED: "CANCELLED",
  REFUNDED: "REFUNDED",
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const EncounterStatus = {
  DRAFT: "DRAFT",
  COMPLETED: "COMPLETED",
} as const;
export type EncounterStatus = (typeof EncounterStatus)[keyof typeof EncounterStatus];

export const InteractionSeverity = {
  CONTRAINDICATED: "CONTRAINDICATED",
  MAJOR: "MAJOR",
  MODERATE: "MODERATE",
  MINOR: "MINOR",
} as const;
export type InteractionSeverity = (typeof InteractionSeverity)[keyof typeof InteractionSeverity];

export const NotificationChannel = {
  IN_APP: "IN_APP",
  EMAIL: "EMAIL",
  SMS: "SMS",
  WHATSAPP: "WHATSAPP",
} as const;
export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

export const NotificationTemplate = {
  BOOKING_CONFIRMATION: "BOOKING_CONFIRMATION",
  APPOINTMENT_REMINDER: "APPOINTMENT_REMINDER",
  APPOINTMENT_CANCELLED: "APPOINTMENT_CANCELLED",
  APPOINTMENT_RESCHEDULED: "APPOINTMENT_RESCHEDULED",
  QUEUE_CALLED: "QUEUE_CALLED",
  YOU_ARE_NEXT: "YOU_ARE_NEXT",
  WAITLIST_PROMOTION: "WAITLIST_PROMOTION",
} as const;
export type NotificationTemplate = (typeof NotificationTemplate)[keyof typeof NotificationTemplate];

export const NotificationStatus = {
  PENDING: "PENDING",
  SENT: "SENT",
  FAILED: "FAILED",
} as const;
export type NotificationStatus = (typeof NotificationStatus)[keyof typeof NotificationStatus];

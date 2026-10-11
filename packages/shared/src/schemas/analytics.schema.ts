import { z } from "zod";

export const AnalyticsQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  departmentId: z.string().optional(),
  doctorId: z.string().optional(),
});

export type AnalyticsQuery = z.infer<typeof AnalyticsQuerySchema>;

export const AnalyticsOverviewSchema = z.object({
  totalRevenue: z.number(),
  totalAppointments: z.number(),
  completedAppointments: z.number(),
  completionRate: z.number(),
  cancelledAppointments: z.number(),
  noShowCount: z.number(),
  noShowRate: z.number(),
  avgWaitTimeMinutes: z.number(),
  avgConsultationTimeMinutes: z.number(),
});

export type AnalyticsOverview = z.infer<typeof AnalyticsOverviewSchema>;

export const RevenueTrendItemSchema = z.object({
  date: z.string(),
  revenue: z.number(),
  invoicesCount: z.number(),
});

export type RevenueTrendItem = z.infer<typeof RevenueTrendItemSchema>;

export const DepartmentRevenueItemSchema = z.object({
  departmentId: z.string(),
  departmentName: z.string(),
  revenue: z.number(),
  appointmentCount: z.number(),
});

export type DepartmentRevenueItem = z.infer<typeof DepartmentRevenueItemSchema>;

export const StatusDistributionItemSchema = z.object({
  status: z.string(),
  count: z.number(),
  percentage: z.number(),
});

export type StatusDistributionItem = z.infer<typeof StatusDistributionItemSchema>;

export const PeakHourHeatmapCellSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6), // 0 = Sun, 1 = Mon ...
  hourOfDay: z.number().int().min(0).max(23),
  appointmentCount: z.number(),
});

export type PeakHourHeatmapCell = z.infer<typeof PeakHourHeatmapCellSchema>;

export const DoctorUtilisationItemSchema = z.object({
  doctorId: z.string(),
  doctorName: z.string(),
  specialization: z.string(),
  bookedCount: z.number(),
  completedCount: z.number(),
  availableSlots: z.number(),
  utilisationRate: z.number(), // 0 to 100
});

export type DoctorUtilisationItem = z.infer<typeof DoctorUtilisationItemSchema>;

export const NoShowAtRiskItemSchema = z.object({
  appointmentId: z.string(),
  patientName: z.string(),
  patientPhone: z.string(),
  doctorName: z.string(),
  startAt: z.string(),
  leadTimeHours: z.number(),
  isPaid: z.boolean(),
  riskScore: z.number().min(0).max(100),
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH"]),
  riskFactors: z.array(z.string()),
});

export type NoShowAtRiskItem = z.infer<typeof NoShowAtRiskItemSchema>;

import { z } from "zod";

export const TriageInputSchema = z.object({
  symptoms: z.string().min(3, "Please describe your symptoms in at least 3 characters").max(2000),
  language: z.enum(["en", "hi", "hinglish"]).default("en"),
  age: z.number().int().min(0).max(120).optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
});

export type TriageInput = z.infer<typeof TriageInputSchema>;

export const TriageResultSchema = z.object({
  isRedFlag: z.boolean(),
  urgency: z.enum(["EMERGENCY", "URGENT", "ROUTINE"]),
  suggestedDepartment: z.string(),
  departmentSlug: z.string().optional(),
  reasoning: z.string(),
  redFlagTrigger: z.string().optional(),
  followUpQuestions: z.array(z.string()).default([]),
  emergencyContacts: z.object({
    nationalAmbulance: z.string().default("108"),
    nationalEmergency: z.string().default("112"),
    hospitalEmergency: z.string().default("+91 11 2345 6789"),
  }),
  disclaimer: z.string(),
});

export type TriageResult = z.infer<typeof TriageResultSchema>;

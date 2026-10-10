import { z } from "zod";
import { UserRole } from "../enums/index.js";

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
const passwordErrorMessage =
  "Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, and one number";

export const RegisterInputSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase().trim(),
  password: z.string().regex(passwordRegex, passwordErrorMessage),
  fullName: z.string().min(2, "Full name must be at least 2 characters").trim(),
  phone: z
    .string()
    .regex(/^\+?[1-9]\d{7,14}$/, "Invalid phone number format")
    .optional(),
  dob: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be YYYY-MM-DD")
    .optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  bloodGroup: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).optional(),
});
export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const LoginInputSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase().trim(),
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const ForgotPasswordInputSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase().trim(),
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInputSchema>;

export const ResetPasswordInputSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  newPassword: z.string().regex(passwordRegex, passwordErrorMessage),
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;

export const ChangePasswordInputSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().regex(passwordRegex, passwordErrorMessage),
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordInputSchema>;

export const VerifyEmailInputSchema = z.object({
  token: z.string().min(1, "Verification token is required"),
});
export type VerifyEmailInput = z.infer<typeof VerifyEmailInputSchema>;

export const CreateStaffInputSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase().trim(),
  fullName: z.string().min(2, "Full name must be at least 2 characters").trim(),
  role: z.enum([UserRole.DOCTOR, UserRole.RECEPTIONIST, UserRole.ADMIN]),
  phone: z
    .string()
    .regex(/^\+?[1-9]\d{7,14}$/, "Invalid phone number format")
    .optional(),
  departmentId: z.string().optional(),
  specialization: z.string().optional(),
});
export type CreateStaffInput = z.infer<typeof CreateStaffInputSchema>;

export const UserSummarySchema = z.object({
  id: z.string(),
  email: z.string().email(),
  fullName: z.string(),
  role: z.nativeEnum(UserRole),
  phone: z.string().nullable().optional(),
  isVerified: z.boolean(),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  mustChangePassword: z.boolean(),
  lastLoginAt: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export const AuthSuccessDataSchema = z.object({
  user: UserSummarySchema,
  accessToken: z.string(),
});
export type AuthSuccessData = z.infer<typeof AuthSuccessDataSchema>;

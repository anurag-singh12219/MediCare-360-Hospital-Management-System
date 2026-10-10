import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User, IUser } from "../users/user.model.js";
import { Patient } from "../patients/patient.model.js";
import { Session } from "./session.model.js";
import { AuditService } from "../audit/audit.service.js";
import { MailService } from "../mail/mail.service.js";
import { AppError } from "../../common/errors/AppError.js";
import {
  RegisterInput,
  LoginInput,
  ChangePasswordInput,
  ResetPasswordInput,
  CreateStaffInput,
  UserRole,
} from "@medicare360/shared";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  getRefreshTokenExpiryDate,
} from "./token.util.js";

export class AuthService {
  static async register(
    input: RegisterInput,
    ip = "unknown",
    userAgent = "unknown"
  ): Promise<{ user: IUser; accessToken: string; refreshToken: string }> {
    const existing = await User.findOne({ email: input.email.toLowerCase() });
    if (existing) {
      throw AppError.conflict("Email is already registered");
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(input.password, salt);
    const verificationToken = crypto.randomBytes(32).toString("hex");

    const user = await User.create({
      email: input.email.toLowerCase(),
      fullName: input.fullName,
      phone: input.phone,
      passwordHash,
      role: UserRole.PATIENT,
      isVerified: false,
      verificationToken,
    });

    // Create Patient profile
    await Patient.create({
      userId: user._id,
      dob: input.dob ? new Date(input.dob) : null,
      gender: input.gender,
      bloodGroup: input.bloodGroup,
    });

    // Dispatch verification email in background
    MailService.sendVerificationEmail(user.email, verificationToken).catch(() => {});

    // Create initial session
    const family = crypto.randomUUID();
    const refreshToken = signRefreshToken({ userId: user._id.toString(), family, version: 1 });
    const refreshTokenHash = hashToken(refreshToken);

    await Session.create({
      userId: user._id,
      refreshTokenHash,
      family,
      expiresAt: getRefreshTokenExpiryDate(),
      ip,
      userAgent,
    });

    const accessToken = signAccessToken({
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
    });

    await AuditService.log({
      actorId: user._id,
      actorEmail: user.email,
      role: user.role,
      action: "AUTH_REGISTER",
      resourceType: "User",
      resourceId: user._id.toString(),
      ip,
      userAgent,
    });

    return { user, accessToken, refreshToken };
  }

  static async login(
    input: LoginInput,
    ip = "unknown",
    userAgent = "unknown"
  ): Promise<{ user: IUser; accessToken: string; refreshToken: string }> {
    const user = await User.findOne({ email: input.email.toLowerCase() }).select("+passwordHash");

    if (!user) {
      await AuditService.log({
        actorEmail: input.email,
        action: "AUTH_LOGIN_FAILED",
        resourceType: "User",
        ip,
        userAgent,
        diff: { reason: "User not found" },
      });
      throw AppError.unauthorized("Invalid email or password");
    }

    const isMatch = await user.comparePassword(input.password);
    if (!isMatch) {
      await AuditService.log({
        actorId: user._id,
        actorEmail: user.email,
        role: user.role,
        action: "AUTH_LOGIN_FAILED",
        resourceType: "User",
        resourceId: user._id.toString(),
        ip,
        userAgent,
        diff: { reason: "Incorrect password" },
      });
      throw AppError.unauthorized("Invalid email or password");
    }

    if (user.status === "SUSPENDED") {
      throw AppError.forbidden("Account is suspended. Please contact hospital administration.");
    }

    user.lastLoginAt = new Date();
    await user.save();

    const family = crypto.randomUUID();
    const refreshToken = signRefreshToken({ userId: user._id.toString(), family, version: 1 });
    const refreshTokenHash = hashToken(refreshToken);

    await Session.create({
      userId: user._id,
      refreshTokenHash,
      family,
      expiresAt: getRefreshTokenExpiryDate(),
      ip,
      userAgent,
    });

    const accessToken = signAccessToken({
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
    });

    await AuditService.log({
      actorId: user._id,
      actorEmail: user.email,
      role: user.role,
      action: "AUTH_LOGIN_SUCCESS",
      resourceType: "User",
      resourceId: user._id.toString(),
      ip,
      userAgent,
    });

    return { user, accessToken, refreshToken };
  }

  static async refresh(
    incomingToken: string,
    ip = "unknown",
    userAgent = "unknown"
  ): Promise<{ user: IUser; accessToken: string; refreshToken: string }> {
    let payload;
    try {
      payload = verifyRefreshToken(incomingToken);
    } catch {
      throw AppError.unauthorized("Invalid or expired refresh token");
    }

    const hashedIncoming = hashToken(incomingToken);
    const session = await Session.findOne({ refreshTokenHash: hashedIncoming });

    // REUSE DETECTION:
    // If session not found or already revoked, an attacker is attempting to replay a rotated token!
    if (!session || session.revokedAt) {
      if (payload.family) {
        // Invalidate ALL sessions in the family
        await Session.updateMany({ family: payload.family }, { revokedAt: new Date() });

        await AuditService.log({
          actorId: payload.userId,
          action: "AUTH_REFRESH_REUSE_DETECTED",
          resourceType: "Session",
          ip,
          userAgent,
          diff: { family: payload.family, compromisedTokenHash: hashedIncoming },
        });
      }

      throw AppError.unauthorized("Session compromised or expired. All sessions revoked.");
    }

    if (session.expiresAt < new Date()) {
      session.revokedAt = new Date();
      await session.save();
      throw AppError.unauthorized("Session has expired");
    }

    const user = await User.findById(session.userId);
    if (!user || user.status === "SUSPENDED") {
      throw AppError.unauthorized("User inactive or suspended");
    }

    // Revoke old session (Rotation)
    session.revokedAt = new Date();
    await session.save();

    // Issue new pair in the same family
    const nextVersion = (payload.version || 1) + 1;
    const newRefreshToken = signRefreshToken({
      userId: user._id.toString(),
      family: session.family,
      version: nextVersion,
    });
    const newRefreshHash = hashToken(newRefreshToken);

    await Session.create({
      userId: user._id,
      refreshTokenHash: newRefreshHash,
      family: session.family,
      expiresAt: getRefreshTokenExpiryDate(),
      ip,
      userAgent,
    });

    const accessToken = signAccessToken({
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
    });

    return { user, accessToken, refreshToken: newRefreshToken };
  }

  static async logout(incomingToken?: string): Promise<void> {
    if (!incomingToken) return;
    const hashed = hashToken(incomingToken);
    await Session.updateOne({ refreshTokenHash: hashed }, { revokedAt: new Date() });
  }

  static async logoutAll(userId: string): Promise<void> {
    await Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
  }

  static async verifyEmail(token: string): Promise<void> {
    const user = await User.findOne({ verificationToken: token }).select("+verificationToken");
    if (!user) {
      throw AppError.badRequest("Invalid or expired verification token");
    }

    user.isVerified = true;
    user.verificationToken = null;
    await user.save();
  }

  static async forgotPassword(email: string): Promise<void> {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Do not reveal if email exists
      return;
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = resetToken;
    user.resetPasswordExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    MailService.sendPasswordResetEmail(user.email, resetToken).catch(() => {});
  }

  static async resetPassword(input: ResetPasswordInput): Promise<void> {
    const user = await User.findOne({
      resetPasswordToken: input.token,
      resetPasswordExpiresAt: { $gt: new Date() },
    }).select("+resetPasswordToken +resetPasswordExpiresAt");

    if (!user) {
      throw AppError.badRequest("Invalid or expired password reset token");
    }

    const salt = await bcrypt.genSalt(12);
    user.passwordHash = await bcrypt.hash(input.newPassword, salt);
    user.resetPasswordToken = null;
    user.resetPasswordExpiresAt = null;
    user.mustChangePassword = false;
    await user.save();

    // Revoke all existing sessions for security
    await Session.updateMany({ userId: user._id }, { revokedAt: new Date() });
  }

  static async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await User.findById(userId).select("+passwordHash");
    if (!user) {
      throw AppError.notFound("User not found");
    }

    const isMatch = await user.comparePassword(input.currentPassword);
    if (!isMatch) {
      throw AppError.badRequest("Current password is incorrect");
    }

    const salt = await bcrypt.genSalt(12);
    user.passwordHash = await bcrypt.hash(input.newPassword, salt);
    user.mustChangePassword = false;
    await user.save();

    // Invalidate sessions other than current
    await Session.updateMany({ userId: user._id }, { revokedAt: new Date() });
  }

  static async createStaffUser(
    input: CreateStaffInput,
    adminId: string
  ): Promise<{ user: IUser; temporaryPassword: string }> {
    const existing = await User.findOne({ email: input.email.toLowerCase() });
    if (existing) {
      throw AppError.conflict("User with this email already exists");
    }

    // Generate random 10-char temporary password meeting requirements
    const temporaryPassword = `Staff#${crypto.randomBytes(4).toString("hex")}1`;
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(temporaryPassword, salt);

    const user = await User.create({
      email: input.email.toLowerCase(),
      fullName: input.fullName,
      phone: input.phone,
      passwordHash,
      role: input.role,
      isVerified: true,
      mustChangePassword: true, // Forces password change on first login
    });

    await AuditService.log({
      actorId: adminId,
      role: UserRole.ADMIN,
      action: "ADMIN_CREATE_STAFF",
      resourceType: "User",
      resourceId: user._id.toString(),
      diff: { email: user.email, role: user.role },
    });

    return { user, temporaryPassword };
  }
}

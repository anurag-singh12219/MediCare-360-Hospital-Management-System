import { Request, Response, NextFunction } from "express";
import { AuthService } from "./auth.service.js";
import { env } from "../../config/env.js";
import { User } from "../users/user.model.js";
import { Patient } from "../patients/patient.model.js";
import { UserRole } from "@medicare360/shared";
import { AppError } from "../../common/errors/AppError.js";

const REFRESH_COOKIE_NAME = "refreshToken";
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: env.NODE_ENV === "production" ? ("none" as const) : ("strict" as const),
  path: "/api/v1/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ip = req.ip || "unknown";
      const userAgent = req.headers["user-agent"] || "unknown";
      const { user, accessToken, refreshToken } = await AuthService.register(
        req.body,
        ip,
        userAgent
      );

      res.cookie(REFRESH_COOKIE_NAME, refreshToken, COOKIE_OPTIONS);
      res.status(201).json({
        success: true,
        data: {
          user,
          accessToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ip = req.ip || "unknown";
      const userAgent = req.headers["user-agent"] || "unknown";
      const { user, accessToken, refreshToken } = await AuthService.login(req.body, ip, userAgent);

      res.cookie(REFRESH_COOKIE_NAME, refreshToken, COOKIE_OPTIONS);
      res.status(200).json({
        success: true,
        data: {
          user,
          accessToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
      if (!incomingToken) {
        throw AppError.unauthorized("Refresh token is required");
      }

      const ip = req.ip || "unknown";
      const userAgent = req.headers["user-agent"] || "unknown";
      const { user, accessToken, refreshToken } = await AuthService.refresh(
        incomingToken,
        ip,
        userAgent
      );

      res.cookie(REFRESH_COOKIE_NAME, refreshToken, COOKIE_OPTIONS);
      res.status(200).json({
        success: true,
        data: {
          user,
          accessToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
      await AuthService.logout(incomingToken);

      res.clearCookie(REFRESH_COOKIE_NAME, { ...COOKIE_OPTIONS, maxAge: 0 });
      res.status(200).json({
        success: true,
        data: { message: "Successfully logged out" },
      });
    } catch (error) {
      next(error);
    }
  }

  static async logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      await AuthService.logoutAll(req.user.userId);

      res.clearCookie(REFRESH_COOKIE_NAME, { ...COOKIE_OPTIONS, maxAge: 0 });
      res.status(200).json({
        success: true,
        data: { message: "Successfully logged out of all devices" },
      });
    } catch (error) {
      next(error);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const user = await User.findById(req.user.userId);
      if (!user) throw AppError.notFound("User not found");

      let patient = null;
      if (user.role === UserRole.PATIENT) {
        patient = await Patient.findOne({ userId: user._id });
      }

      res.status(200).json({
        success: true,
        data: { user, patient },
      });
    } catch (error) {
      next(error);
    }
  }

  static async verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await AuthService.verifyEmail(req.body.token);
      res.status(200).json({
        success: true,
        data: { message: "Email successfully verified" },
      });
    } catch (error) {
      next(error);
    }
  }

  static async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await AuthService.forgotPassword(req.body.email);
      res.status(200).json({
        success: true,
        data: {
          message: "If an account with this email exists, a reset link has been dispatched.",
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await AuthService.resetPassword(req.body);
      res.status(200).json({
        success: true,
        data: { message: "Password reset successful. Please log in with your new password." },
      });
    } catch (error) {
      next(error);
    }
  }

  static async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      await AuthService.changePassword(req.user.userId, req.body);
      res.status(200).json({
        success: true,
        data: { message: "Password changed successfully" },
      });
    } catch (error) {
      next(error);
    }
  }

  static async createStaffUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const result = await AuthService.createStaffUser(req.body, req.user.userId);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

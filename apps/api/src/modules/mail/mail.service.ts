import { logger } from "../../config/logger.js";
import { env } from "../../config/env.js";

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export class MailService {
  static async sendMail(options: MailOptions): Promise<void> {
    if (env.NODE_ENV === "test" || env.NODE_ENV === "development") {
      logger.info(
        {
          to: options.to,
          subject: options.subject,
        },
        `[MOCK EMAIL SENT] to: ${options.to} | Subject: ${options.subject}`
      );
      return;
    }

    // In production with credentials configured:
    logger.info(`Sending email to ${options.to}`);
  }

  static async sendVerificationEmail(email: string, token: string): Promise<void> {
    const verificationUrl = `${env.CORS_ORIGIN}/verify-email?token=${token}`;
    await this.sendMail({
      to: email,
      subject: "MediCare 360 – Verify your email address",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #059669;">Welcome to MediCare 360</h2>
          <p>Thank you for registering. Please click the button below to verify your email address:</p>
          <p><a href="${verificationUrl}" style="display: inline-block; padding: 10px 20px; background-color: #059669; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">Verify Email</a></p>
          <p>Or paste this link into your browser: <br/><code>${verificationUrl}</code></p>
          <p style="color: #64748b; font-size: 0.85rem;">If you did not create an account, you can safely ignore this email.</p>
        </div>
      `,
    });
  }

  static async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetUrl = `${env.CORS_ORIGIN}/reset-password?token=${token}`;
    await this.sendMail({
      to: email,
      subject: "MediCare 360 – Password reset request",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #059669;">Reset your password</h2>
          <p>We received a request to reset your MediCare 360 account password.</p>
          <p><a href="${resetUrl}" style="display: inline-block; padding: 10px 20px; background-color: #059669; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">Reset Password</a></p>
          <p>Or paste this link into your browser: <br/><code>${resetUrl}</code></p>
          <p style="color: #64748b; font-size: 0.85rem;">This link expires in 1 hour. If you did not request this, please contact support.</p>
        </div>
      `,
    });
  }
}

import { Router } from "express";
import { AuthController } from "./auth.controller.js";
import { validate } from "../../common/middleware/validate.js";
import { requireAuth } from "../../common/middleware/auth.js";
import { authRateLimiter } from "../../common/middleware/rateLimit.js";
import {
  RegisterInputSchema,
  LoginInputSchema,
  VerifyEmailInputSchema,
  ForgotPasswordInputSchema,
  ResetPasswordInputSchema,
  ChangePasswordInputSchema,
} from "@medicare360/shared";

const router: Router = Router();

router.post("/register", validate({ body: RegisterInputSchema }), AuthController.register);
router.post("/login", authRateLimiter, validate({ body: LoginInputSchema }), AuthController.login);
router.post("/refresh", AuthController.refresh);
router.post("/logout", AuthController.logout);
router.post("/logout-all", requireAuth, AuthController.logoutAll);
router.get("/me", requireAuth, AuthController.me);
router.post(
  "/verify-email",
  validate({ body: VerifyEmailInputSchema }),
  AuthController.verifyEmail
);
router.post(
  "/forgot-password",
  authRateLimiter,
  validate({ body: ForgotPasswordInputSchema }),
  AuthController.forgotPassword
);
router.post(
  "/reset-password",
  validate({ body: ResetPasswordInputSchema }),
  AuthController.resetPassword
);
router.post(
  "/change-password",
  requireAuth,
  validate({ body: ChangePasswordInputSchema }),
  AuthController.changePassword
);

export default router;

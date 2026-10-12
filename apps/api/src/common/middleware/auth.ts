import { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/AppError.js";
import { verifyAccessToken, AccessTokenPayload } from "../../modules/auth/token.util.js";
import { UserRole } from "@medicare360/shared";

import { User } from "../../modules/users/user.model.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(AppError.unauthorized("Authentication token required"));
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return next(AppError.unauthorized("Authentication token required"));
  }

  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(AppError.unauthorized("Invalid or expired authentication token"));
  }

  try {
    const user = await User.findById(payload.userId).select("status");
    if (!user || user.status === "SUSPENDED") {
      return next(AppError.unauthorized("Account is suspended or invalid"));
    }
    req.user = payload;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(err);
  }
}

export function requireRole(...allowedRoles: (UserRole | UserRole[])[]) {
  const flattened = allowedRoles.flat();
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw AppError.unauthorized("Authentication required");
    }

    if (!flattened.includes(req.user.role)) {
      throw AppError.forbidden(`Access restricted to roles: ${flattened.join(", ")}`);
    }

    next();
  };
}

export function requireOwnershipOrRole(paramName = "id", ...staffRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw AppError.unauthorized("Authentication required");
    }

    const resourceId = req.params[paramName];
    const isOwner = req.user.userId === resourceId;
    const isAuthorizedStaff = staffRoles.includes(req.user.role);

    if (!isOwner && !isAuthorizedStaff) {
      throw AppError.forbidden("You do not have permission to access this resource");
    }

    next();
  };
}

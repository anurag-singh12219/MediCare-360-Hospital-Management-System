import { Router } from "express";
import { NotificationController } from "./notification.controller.js";
import { requireAuth } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { UpdateNotificationPreferencesSchema } from "@medicare360/shared";

const router: Router = Router();

router.use(requireAuth);

router.get("/", NotificationController.listNotifications);
router.get("/unread-count", NotificationController.getUnreadCount);
router.patch("/:id/read", NotificationController.markAsRead);
router.post("/mark-all-read", NotificationController.markAllAsRead);

router.get("/preferences", NotificationController.getPreferences);
router.put(
  "/preferences",
  validate({ body: UpdateNotificationPreferencesSchema }),
  NotificationController.updatePreferences
);

export default router;

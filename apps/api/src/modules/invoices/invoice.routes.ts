import { Router } from "express";
import { InvoiceController } from "./invoice.controller.js";
import { requireAuth, requireRole } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { InvoiceQuerySchema, UserRole } from "@medicare360/shared";

const router: Router = Router();

router.get(
  "/my",
  requireAuth,
  validate({ query: InvoiceQuerySchema }),
  InvoiceController.getMyInvoices
);

router.get("/:id/pdf", requireAuth, InvoiceController.downloadPdf);

router.get("/:id", requireAuth, InvoiceController.getById);

router.get(
  "/",
  requireAuth,
  requireRole(UserRole.ADMIN, UserRole.RECEPTIONIST),
  validate({ query: InvoiceQuerySchema }),
  InvoiceController.getAll
);

export const invoiceRouter: Router = router;

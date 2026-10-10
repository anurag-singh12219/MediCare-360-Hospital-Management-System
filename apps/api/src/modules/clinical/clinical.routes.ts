import { Router, Request, Response, NextFunction } from "express";
import { ClinicalService } from "./clinical.service.js";
import { AppError } from "../../common/errors/AppError.js";

const router: Router = Router();

/**
 * @openapi
 * /clinical/medicines:
 *   get:
 *     summary: Search medicines in clinical directory
 *     tags: [Clinical]
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: drugClass
 *         schema:
 *           type: string
 *       - in: query
 *         name: form
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: List of medicines
 */
router.get("/medicines", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { search, drugClass, form, page, limit } = req.query;
    const result = await ClinicalService.searchMedicines({
      search: typeof search === "string" ? search : undefined,
      drugClass: typeof drugClass === "string" ? drugClass : undefined,
      form: typeof form === "string" ? form : undefined,
      page: page ? parseInt(page as string, 10) : undefined,
      limit: limit ? parseInt(limit as string, 10) : undefined,
    });

    res.status(200).json({
      success: true,
      data: {
        medicines: result.medicines,
      },
      meta: result.pagination,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @openapi
 * /clinical/interactions/check:
 *   post:
 *     summary: Check drug-drug interactions for a list of medicine IDs
 *     tags: [Clinical]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [medicineIds]
 *             properties:
 *               medicineIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Interaction check result
 */
router.post("/interactions/check", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { medicineIds } = req.body;
    if (!Array.isArray(medicineIds)) {
      throw AppError.badRequest("medicineIds must be an array of string IDs");
    }

    const result = await ClinicalService.checkInteractions(medicineIds);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

export default router;

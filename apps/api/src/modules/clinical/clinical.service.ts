import { Medicine, Interaction } from "./medicine.model.js";

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface SearchMedicineParams {
  search?: string;
  drugClass?: string;
  form?: string;
  page?: number;
  limit?: number;
}

export class ClinicalService {
  static async searchMedicines(params: SearchMedicineParams) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { isActive: true };

    if (params.search && params.search.trim()) {
      const escaped = escapeRegex(params.search.trim());
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { genericName: { $regex: escaped, $options: "i" } },
      ];
    }

    if (params.drugClass) {
      filter.drugClass = params.drugClass;
    }

    if (params.form) {
      filter.form = params.form;
    }

    const [medicines, total] = await Promise.all([
      Medicine.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
      Medicine.countDocuments(filter),
    ]);

    return {
      medicines,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async checkInteractions(medicineIds: string[]): Promise<{
    hasInteraction: boolean;
    interactions: Array<{
      drugA: { id: string; name: string; drugClass: string };
      drugB: { id: string; name: string; drugClass: string };
      severity: string;
      note: string;
    }>;
  }> {
    if (!medicineIds || medicineIds.length < 2) {
      return { hasInteraction: false, interactions: [] };
    }

    const medicines = await Medicine.find({ _id: { $in: medicineIds } });
    const detected: Array<{
      drugA: { id: string; name: string; drugClass: string };
      drugB: { id: string; name: string; drugClass: string };
      severity: string;
      note: string;
    }> = [];

    for (let i = 0; i < medicines.length; i++) {
      for (let j = i + 1; j < medicines.length; j++) {
        const medA = medicines[i]!;
        const medB = medicines[j]!;

        const conflict = await Interaction.findOne({
          $or: [
            { drugClassA: medA.drugClass, drugClassB: medB.drugClass },
            { drugClassA: medB.drugClass, drugClassB: medA.drugClass },
          ],
        });

        if (conflict) {
          detected.push({
            drugA: { id: medA._id.toString(), name: medA.name, drugClass: medA.drugClass },
            drugB: { id: medB._id.toString(), name: medB.name, drugClass: medB.drugClass },
            severity: conflict.severity,
            note: conflict.note,
          });
        }
      }
    }

    return {
      hasInteraction: detected.length > 0,
      interactions: detected,
    };
  }
}

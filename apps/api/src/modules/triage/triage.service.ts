import { checkRedFlags } from "./redFlags.js";
import { GeminiTriageProvider } from "./providers/geminiTriage.provider.js";
import type { ITriageProvider } from "./providers/triageProvider.interface.js";
import { logger } from "../../config/logger.js";
import type { TriageInput, TriageResult } from "@medicare360/shared";

export class TriageService {
  private static provider: ITriageProvider = new GeminiTriageProvider();

  /**
   * Allows injecting a custom provider (e.g., in unit/integration tests)
   */
  static setProvider(provider: ITriageProvider) {
    this.provider = provider;
  }

  static getProvider(): ITriageProvider {
    return this.provider;
  }

  /**
   * Main triage assessment pipeline
   */
  static async evaluate(input: TriageInput): Promise<TriageResult> {
    // 1. Strict Red-Flag Check
    const redFlagMatch = checkRedFlags(input.symptoms);

    if (redFlagMatch.isRedFlag) {
      logger.warn(
        {
          category: redFlagMatch.category,
          language: input.language,
        },
        "[TriageService] Acute red-flag condition detected. Immediately routing to EMERGENCY without LLM call."
      );

      // NOTICE: LLM provider is NEVER invoked for red flags!
      return {
        isRedFlag: true,
        urgency: "EMERGENCY",
        suggestedDepartment: "Emergency Medicine",
        departmentSlug: "emergency",
        redFlagTrigger: redFlagMatch.category || "Critical Life-Threatening Condition",
        reasoning:
          "Your reported symptoms match an acute medical emergency requiring immediate evaluation. Do not wait for a scheduled outpatient clinic visit.",
        followUpQuestions: [
          "Are you accompanied by a family member or bystander who can assist you?",
          "Have you dialled emergency ambulance 108 or 112?",
        ],
        emergencyContacts: {
          nationalAmbulance: "108",
          nationalEmergency: "112",
          hospitalEmergency: "+91 11 2345 6789",
        },
        disclaimer:
          "EMERGENCY ALERT: MediCare 360 AI Triage detected critical clinical red flags. Immediately call 108 or proceed to the nearest emergency room.",
      };
    }

    // 2. Call Active LLM Provider
    logger.info(
      { provider: this.provider.name, language: input.language },
      "[TriageService] Evaluating non-emergency symptoms with triage provider"
    );

    const result = await this.provider.assess(input);

    // 3. Clinical Privacy Assurance:
    // Raw symptom text is NEVER stored in the database.
    logger.info(
      {
        urgency: result.urgency,
        suggestedDepartment: result.suggestedDepartment,
        isRedFlag: result.isRedFlag,
      },
      "[TriageService] Triage assessment completed successfully"
    );

    return result;
  }
}

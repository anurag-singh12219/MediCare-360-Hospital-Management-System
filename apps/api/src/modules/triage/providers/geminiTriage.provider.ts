import type { ITriageProvider } from "./triageProvider.interface.js";
import { MockTriageProvider } from "./mockTriage.provider.js";
import { env } from "../../../config/env.js";
import { logger } from "../../../config/logger.js";
import { TriageResultSchema } from "@medicare360/shared";
import type { TriageInput, TriageResult } from "@medicare360/shared";

export class GeminiTriageProvider implements ITriageProvider {
  name = "GeminiTriageProvider";
  private fallbackProvider = new MockTriageProvider();

  async assess(input: TriageInput): Promise<TriageResult> {
    const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;

    if (!apiKey || apiKey === "mock_gemini_key" || apiKey === "test_gemini_key") {
      logger.info(
        "[GeminiTriageProvider] No active Gemini API key configured; using deterministic fallback provider"
      );
      return this.fallbackProvider.assess(input);
    }

    const systemPrompt = `You are the MediCare 360 AI Medical Triage Assistant.
Your duty is to assist patients by suggesting which hospital department specialist they should visit and their consultation urgency.
Departments available at MediCare 360:
- Cardiology
- Neurology
- Orthopedics
- Pediatrics
- Dermatology
- General Medicine
- Gynecology & Obstetrics
- Ophthalmology

Urgency categories:
- ROUTINE (non-acute, chronic, regular consultation)
- URGENT (acute symptoms needing same-day attention, but not immediately life-threatening)
- EMERGENCY (life-threatening, severe distress)

Output ONLY valid JSON matching this exact structure:
{
  "isRedFlag": false,
  "urgency": "ROUTINE" | "URGENT" | "EMERGENCY",
  "suggestedDepartment": "Cardiology" | "Neurology" | "Orthopedics" | "Pediatrics" | "Dermatology" | "General Medicine" | "Gynecology & Obstetrics" | "Ophthalmology",
  "departmentSlug": string (kebab-case department slug),
  "reasoning": string (patient-friendly medical rationale in 2-3 sentences),
  "followUpQuestions": string[] (2-3 helpful clarifying clinical questions),
  "emergencyContacts": {
    "nationalAmbulance": "108",
    "nationalEmergency": "112",
    "hospitalEmergency": "+91 11 2345 6789"
  },
  "disclaimer": "MediCare 360 AI Triage is an informational clinical decision-support tool, not a medical diagnosis. In case of acute or life-threatening symptoms, immediately call 108 or visit the nearest emergency room."
}`;

    const userMessage = `Patient Symptom Report:
- Symptoms: "${input.symptoms}"
- Language: ${input.language}
- Age: ${input.age ?? "Not provided"}
- Gender: ${input.gender ?? "Not provided"}`;

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: `${systemPrompt}\n\n${userMessage}` }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`Gemini API error status: ${response.status} ${response.statusText}`);
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error("No text returned by Gemini");
      }

      const parsed = JSON.parse(rawText);
      const validated = TriageResultSchema.parse(parsed);
      if (validated.urgency === "EMERGENCY") {
        validated.isRedFlag = true;
      }
      return validated;
    } catch (err: unknown) {
      logger.warn(
        { err },
        "[GeminiTriageProvider] LLM call or parsing failed; utilizing deterministic safe fallback"
      );
      return this.fallbackProvider.assess(input);
    }
  }
}

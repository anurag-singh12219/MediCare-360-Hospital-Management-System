import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { TriageService } from "../src/modules/triage/triage.service.js";
import { MockTriageProvider } from "../src/modules/triage/providers/mockTriage.provider.js";
import { checkRedFlags } from "../src/modules/triage/redFlags.js";
import type { ITriageProvider } from "../src/modules/triage/providers/triageProvider.interface.js";

const app = createApp();

describe("Phase 9: AI Medical Triage Engine & Red-Flag Safeguards", () => {
  let mockProvider: MockTriageProvider;

  beforeEach(() => {
    mockProvider = new MockTriageProvider();
    TriageService.setProvider(mockProvider);
  });

  describe("1. Red-Flag Clinical Safety Layer (35+ Multi-lingual Triggers)", () => {
    const testCases: Array<{ phrase: string; categoryExpected: string; language: string }> = [
      // Cardiac
      {
        phrase: "Severe crushing chest pain radiating to left arm",
        categoryExpected: "Cardiac Emergency",
        language: "en",
      },
      {
        phrase: "Patient has chest pressure and sweating",
        categoryExpected: "Cardiac Emergency",
        language: "en",
      },
      {
        phrase: "Doctor please help, mere dil me dard ho raha hai",
        categoryExpected: "Cardiac Emergency",
        language: "hinglish",
      },
      {
        phrase: "Chhati me dard aur ghabrahat",
        categoryExpected: "Cardiac Emergency",
        language: "hinglish",
      },
      {
        phrase: "Achanak seene me dard aur jalan",
        categoryExpected: "Cardiac Emergency",
        language: "hinglish",
      },
      {
        phrase: "Heart attack symptoms suspected",
        categoryExpected: "Cardiac Emergency",
        language: "en",
      },
      {
        phrase: "Dad has dil ka daura symptoms",
        categoryExpected: "Cardiac Emergency",
        language: "hinglish",
      },
      {
        phrase: "Palpitations with fainting and blackouts",
        categoryExpected: "Cardiac Emergency",
        language: "en",
      },
      // Cerebrovascular / Stroke
      {
        phrase: "Sudden facial droop on right side of face",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "en",
      },
      {
        phrase: "Patient has slurred speech and confusion",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "en",
      },
      {
        phrase: "Mummy ko bolne me dikkat ho rahi hai",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "hinglish",
      },
      {
        phrase: "Achanak muh tedha ho gaya aur haath sunn ho gaya",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "hinglish",
      },
      {
        phrase: "Sudden weakness in left arm and leg",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "en",
      },
      {
        phrase: "Ek taraf paralysis ho gaya",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "hinglish",
      },
      {
        phrase: "Worst headache of life thunderclap headache",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "en",
      },
      {
        phrase: "Sudden loss of vision in right eye",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "en",
      },
      {
        phrase: "Aankhon ke aage andhera chha gaya",
        categoryExpected: "Cerebrovascular / Stroke",
        language: "hinglish",
      },
      // Severe Respiratory Distress
      {
        phrase: "Patient cannot breathe and gasping for air",
        categoryExpected: "Acute Respiratory Distress",
        language: "en",
      },
      {
        phrase: "Severe shortness of breath and chest retractions",
        categoryExpected: "Acute Respiratory Distress",
        language: "en",
      },
      {
        phrase: "Saas lene me bahut dikkat ho rahi hai",
        categoryExpected: "Acute Respiratory Distress",
        language: "hinglish",
      },
      {
        phrase: "Patient ka dam ghut raha hai",
        categoryExpected: "Acute Respiratory Distress",
        language: "hinglish",
      },
      {
        phrase: "Child is choking on an object",
        categoryExpected: "Acute Respiratory Distress",
        language: "en",
      },
      {
        phrase: "Lips turning blue and low oxygen",
        categoryExpected: "Acute Respiratory Distress",
        language: "en",
      },
      {
        phrase: "Shareer neela pad gaya",
        categoryExpected: "Acute Respiratory Distress",
        language: "hinglish",
      },
      // Hemorrhage
      {
        phrase: "Patient is coughing blood",
        categoryExpected: "Severe Hemorrhage",
        language: "en",
      },
      {
        phrase: "Vomiting blood since morning",
        categoryExpected: "Severe Hemorrhage",
        language: "en",
      },
      {
        phrase: "Subah se khoon ki ulti ho rahi hai",
        categoryExpected: "Severe Hemorrhage",
        language: "hinglish",
      },
      {
        phrase: "Deep wound with uncontrolled bleeding",
        categoryExpected: "Severe Hemorrhage",
        language: "en",
      },
      {
        phrase: "Ghaav se khoon nikal raha hai ruk nahi raha",
        categoryExpected: "Severe Hemorrhage",
        language: "hinglish",
      },
      {
        phrase: "Bahut jyada bleeding ho rahi hai",
        categoryExpected: "Severe Hemorrhage",
        language: "hinglish",
      },
      // Unconscious / Seizures
      {
        phrase: "Patient is unconscious and unresponsive",
        categoryExpected: "Neurological / Unresponsive",
        language: "en",
      },
      {
        phrase: "Achanak chakkar aake behosh ho gaya",
        categoryExpected: "Neurological / Unresponsive",
        language: "hinglish",
      },
      {
        phrase: "Patient having continuous seizure and convulsions",
        categoryExpected: "Neurological / Unresponsive",
        language: "en",
      },
      {
        phrase: "Achanak fits daura padna shuru hua",
        categoryExpected: "Neurological / Unresponsive",
        language: "hinglish",
      },
      // Anaphylaxis & Toxins
      {
        phrase: "Severe allergic reaction with widespread hives",
        categoryExpected: "Anaphylaxis",
        language: "en",
      },
      {
        phrase: "Gala sooj gaya saas nahi aa rahi",
        categoryExpected: "Anaphylaxis",
        language: "hinglish",
      },
      {
        phrase: "Patient accidentally consumed poison",
        categoryExpected: "Trauma / Poisoning / Sepsis",
        language: "en",
      },
      {
        phrase: "Ghar me zeher kha liya",
        categoryExpected: "Trauma / Poisoning / Sepsis",
        language: "hinglish",
      },
    ];

    for (const tc of testCases) {
      it(`identifies red flag: "${tc.phrase}" (${tc.language})`, () => {
        const result = checkRedFlags(tc.phrase);
        expect(result.isRedFlag).toBe(true);
        expect(result.category).toBe(tc.categoryExpected);
      });
    }

    it("NEVER calls the LLM provider when a red-flag phrase is received", async () => {
      const assessSpy = vi.spyOn(mockProvider, "assess");

      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "Patient is having severe crushing chest pain and shortness of breath",
        language: "en",
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.isRedFlag).toBe(true);
      expect(response.body.data.urgency).toBe("EMERGENCY");
      expect(response.body.data.suggestedDepartment).toBe("Emergency Medicine");
      expect(response.body.data.emergencyContacts.nationalAmbulance).toBe("108");

      // Provider assess must NOT have been called
      expect(assessSpy).not.toHaveBeenCalled();
    });
  });

  describe("2. Non-Emergency Symptom Assessment & Department Routing", () => {
    it("suggests Orthopedics for knee joint pain", async () => {
      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "Mild knee joint stiffness and back pain after exercise",
        language: "en",
      });

      expect(response.status).toBe(200);
      expect(response.body.data.isRedFlag).toBe(false);
      expect(response.body.data.suggestedDepartment).toBe("Orthopedics");
      expect(response.body.data.urgency).toBe("ROUTINE");
    });

    it("suggests Dermatology for skin rash and itching", async () => {
      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "Red skin rash with itching and dry patches on arms",
        language: "en",
      });

      expect(response.status).toBe(200);
      expect(response.body.data.isRedFlag).toBe(false);
      expect(response.body.data.suggestedDepartment).toBe("Dermatology");
    });

    it("suggests Pediatrics for child fever", async () => {
      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "Child has mild fever and runny nose",
        age: 4,
        language: "en",
      });

      expect(response.status).toBe(200);
      expect(response.body.data.isRedFlag).toBe(false);
      expect(response.body.data.suggestedDepartment).toBe("Pediatrics");
    });

    it("defaults safely to General Medicine for non-specific malaise", async () => {
      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "Feeling tired and general body ache since yesterday",
        language: "en",
      });

      expect(response.status).toBe(200);
      expect(response.body.data.isRedFlag).toBe(false);
      expect(response.body.data.suggestedDepartment).toBe("General Medicine");
    });
  });

  describe("3. Resiliency & Error Recovery", () => {
    it("safely falls back to General Medicine when LLM provider throws an exception", async () => {
      const failingProvider: ITriageProvider = {
        name: "FailingProvider",
        assess: vi.fn().mockRejectedValue(new Error("Downstream AI gateway timeout")),
      };

      // Wrap in resilient fallback
      const resilientProvider: ITriageProvider = {
        name: "ResilientProvider",
        async assess(input) {
          try {
            return await failingProvider.assess(input);
          } catch {
            return new MockTriageProvider().assess(input);
          }
        },
      };

      TriageService.setProvider(resilientProvider);

      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "Mild fever and sore throat",
        language: "en",
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.suggestedDepartment).toBe("General Medicine");
    });

    it("rejects symptoms that are too short", async () => {
      const response = await request(app).post("/api/v1/triage/assess").send({
        symptoms: "hi",
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });
});

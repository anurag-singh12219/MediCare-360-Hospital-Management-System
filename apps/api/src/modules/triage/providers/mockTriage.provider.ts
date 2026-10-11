import type { ITriageProvider } from "./triageProvider.interface.js";
import type { TriageInput, TriageResult } from "@medicare360/shared";

export class MockTriageProvider implements ITriageProvider {
  name = "MockTriageProvider";

  async assess(input: TriageInput): Promise<TriageResult> {
    const text = input.symptoms.toLowerCase();

    let suggestedDepartment = "General Medicine";
    let departmentSlug = "general-medicine";
    let urgency: "ROUTINE" | "URGENT" | "EMERGENCY" = "ROUTINE";
    let reasoning =
      "Your reported symptoms match primary general healthcare. A General Physician can perform an initial physical checkup and order routine lab investigations.";
    const followUpQuestions: string[] = [
      "How many days have you been experiencing these symptoms?",
      "Are you currently taking any prescription medications?",
    ];

    if (
      text.includes("heart") ||
      text.includes("palpitation") ||
      text.includes("cholesterol") ||
      text.includes("high bp") ||
      text.includes("blood pressure")
    ) {
      suggestedDepartment = "Cardiology";
      departmentSlug = "cardiology";
      urgency = text.includes("palpitation") ? "URGENT" : "ROUTINE";
      reasoning =
        "Your cardiovascular symptoms warrant consultation with a Cardiologist for ECG, blood pressure tracking, or echocardiography.";
      followUpQuestions.push("Do you have a personal or family history of hypertension?");
    } else if (
      text.includes("brain") ||
      text.includes("headache") ||
      text.includes("migraine") ||
      text.includes("nerve") ||
      text.includes("tingling") ||
      text.includes("numbness") ||
      text.includes("dizzy") ||
      text.includes("vertigo")
    ) {
      suggestedDepartment = "Neurology";
      departmentSlug = "neurology";
      urgency = text.includes("severe") || text.includes("vertigo") ? "URGENT" : "ROUTINE";
      reasoning =
        "Persistent headache, vertigo, or neurological tingling are best diagnosed by a Neurologist with cranial evaluation.";
      followUpQuestions.push("Is the headache throbbing or associated with sensitivity to light?");
    } else if (
      text.includes("bone") ||
      text.includes("joint") ||
      text.includes("knee") ||
      text.includes("back pain") ||
      text.includes("spine") ||
      text.includes("fracture") ||
      text.includes("arthritis") ||
      text.includes("shoulder")
    ) {
      suggestedDepartment = "Orthopedics";
      departmentSlug = "orthopedics";
      urgency = text.includes("fracture") || text.includes("unable to walk") ? "URGENT" : "ROUTINE";
      reasoning =
        "Musculoskeletal pain, joint swelling, or mobility restrictions should be evaluated by an Orthopedic specialist.";
      followUpQuestions.push("Did this pain start after a specific physical injury or fall?");
    } else if (
      text.includes("skin") ||
      text.includes("rash") ||
      text.includes("itching") ||
      text.includes("acne") ||
      text.includes("hair fall") ||
      text.includes("eczema") ||
      text.includes("allergy")
    ) {
      suggestedDepartment = "Dermatology";
      departmentSlug = "dermatology";
      urgency = "ROUTINE";
      reasoning =
        "Dermal irritations, rashes, or chronic skin allergies should be examined by a Dermatologist.";
      followUpQuestions.push("Have you recently switched cosmetic products or soaps?");
    } else if (
      text.includes("child") ||
      text.includes("baby") ||
      text.includes("infant") ||
      text.includes("toddler") ||
      (input.age != null && input.age < 15)
    ) {
      suggestedDepartment = "Pediatrics";
      departmentSlug = "pediatrics";
      urgency = text.includes("high fever") ? "URGENT" : "ROUTINE";
      reasoning =
        "Pediatric cases require specialized dosage regimens and clinical care under a Pediatrician.";
      followUpQuestions.push("Has the child been receiving fluids and urinating normally?");
    } else if (
      text.includes("pregnancy") ||
      text.includes("period") ||
      text.includes("menstrual") ||
      text.includes("gynec") ||
      text.includes("pcos")
    ) {
      suggestedDepartment = "Gynecology & Obstetrics";
      departmentSlug = "gynecology";
      urgency = "ROUTINE";
      reasoning =
        "Women's reproductive health and maternal well-being are best assessed by a Gynecologist.";
      followUpQuestions.push("When was the date of your last menstrual cycle?");
    } else if (
      text.includes("eye") ||
      text.includes("vision") ||
      text.includes("blurry") ||
      text.includes("cataract") ||
      text.includes("red eye")
    ) {
      suggestedDepartment = "Ophthalmology";
      departmentSlug = "ophthalmology";
      urgency = text.includes("sudden") ? "URGENT" : "ROUTINE";
      reasoning =
        "Visual disturbances and ocular discomfort require slit-lamp examination by an Ophthalmologist.";
      followUpQuestions.push("Are you experiencing any discharge or pain when looking at light?");
    }

    return {
      isRedFlag: false,
      urgency,
      suggestedDepartment,
      departmentSlug,
      reasoning,
      followUpQuestions,
      emergencyContacts: {
        nationalAmbulance: "108",
        nationalEmergency: "112",
        hospitalEmergency: "+91 11 2345 6789",
      },
      disclaimer:
        "MediCare 360 AI Triage is an informational clinical decision-support tool, not a medical diagnosis. In case of acute or life-threatening symptoms, immediately call 108 or visit the nearest emergency room.",
    };
  }
}

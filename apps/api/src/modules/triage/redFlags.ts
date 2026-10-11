/**
 * Medical Triage Red-Flag Rules Engine
 *
 * Implements strict clinical safety rules. If any red-flag phrase or pattern
 * is detected, the triage engine immediately issues an EMERGENCY alert, prompts the
 * patient to call national emergency services (108 / 112) or reach an ER immediately,
 * and COMPLETELY BYPASSES any LLM evaluation.
 *
 * Covers 35+ high-acuity triggers across English, Hindi transliteration, and Hinglish.
 */

export interface RedFlagMatch {
  isRedFlag: boolean;
  trigger?: string;
  category?: string;
}

export const RED_FLAG_RULES: { category: string; patterns: RegExp[] }[] = [
  // 1. Acute Cardiac / Chest Pain
  {
    category: "Cardiac Emergency",
    patterns: [
      /\bchest\s*(pain|pressure|tightness|heaviness|burning|crushing)\b/i,
      /\bcrushing\s*chest\b/i,
      /\bheart\s*attack\b/i,
      /\bdil\s*(ka\s*daura|me\s*dard)\b/i,
      /\bchhati\s*me\s*dard\b/i,
      /\bseene\s*me\s*(dard|jalan|dabav)\b/i,
      /\bpain\s*(radiating\s*to\s*(left\s*arm|jaw|neck|back))\b/i,
      /\bleft\s*arm\s*(me\s*)?dard\b/i,
      /\bpalpitations\s*with\s*(fainting|dizziness|sweating)\b/i,
    ],
  },
  // 2. Stroke / Neurological Deficits (BEFAST)
  {
    category: "Cerebrovascular / Stroke",
    patterns: [
      /\b(facial\s*droop|face\s*drooping)\b/i,
      /\b(slurred\s*speech|speech\s*difficulty|unable\s*to\s*speak)\b/i,
      /\b(bolne\s*me\s*(dikkat|takleef))\b/i,
      /\b(muh\s*tedha|chehra\s*tedha)\b/i,
      /\b(sudden\s*weakness|sudden\s*numbness|arm\s*weakness)\b/i,
      /\b(stroke|paralysis|ek\s*taraf\s*kamzori)\b/i,
      /\b(thunderclap\s*headache|worst\s*headache\s*of\s*(my\s*)?life)\b/i,
      /\b(sudden\s*loss\s*of\s*vision|aankhon\s*ke\s*aage\s*andhera)\b/i,
    ],
  },
  // 3. Severe Respiratory Distress
  {
    category: "Acute Respiratory Distress",
    patterns: [
      /\b(cannot\s*breathe|unable\s*to\s*breathe|struggling\s*to\s*breathe)\b/i,
      /\b(severe\s*shortness\s*of\s*breath|gasping\s*for\s*air)\b/i,
      /\b(saas\s*(nahi\s*aarahi|lene\s*me\s*bahut\s*dikkat|phool\s*rahi\s*hai))\b/i,
      /\b(dam\s*ghut\s*raha\s*hai)\b/i,
      /\b(choking|throat\s*closing|swollen\s*tongue\s*cannot\s*breathe)\b/i,
      /\b(stridor|cyanosis|turning\s*blue)\b/i,
      /\b(lips\s*turning\s*blue|neela\s*pad\s*gaya)\b/i,
    ],
  },
  // 4. Massive Hemorrhage / Bleeding
  {
    category: "Severe Hemorrhage",
    patterns: [
      /\b(coughing\s*(up\s*)?blood|hemoptysis)\b/i,
      /\b(vomiting\s*blood|hematemesis)\b/i,
      /\b(khoon\s*ki\s*ulti|khoon\s*ki\s*vomit)\b/i,
      /\b(khoon\s*(behta\s*ja\s*raha|nikal\s*raha\s*hai))\b/i,
      /\b(uncontrolled\s*bleeding|bleeding\s*profusely)\b/i,
      /\b(bahut\s*jyada\s*bleeding|khoon\s*band\s*nahi\s*ho\s*raha)\b/i,
      /\b(blood\s*in\s*stool\s*with\s*dizziness)\b/i,
    ],
  },
  // 5. Altered Mental State / Seizures
  {
    category: "Neurological / Unresponsive",
    patterns: [
      /\b(unconscious|loss\s*of\s*consciousness|unresponsive)\b/i,
      /\b(behosh\s*(ho\s*gaya|pad\s*gaya|hai))\b/i,
      /\b(chakkar\s*aake\s*behosh)\b/i,
      /\b(seizure|convulsions|fits)\b/i,
      /\b(daura\s*(padna|pada|aana))\b/i,
      /\b(mrigi\s*ka\s*daura)\b/i,
    ],
  },
  // 6. Anaphylaxis / Severe Allergic Reaction
  {
    category: "Anaphylaxis",
    patterns: [
      /\b(anaphylaxis|anaphylactic\s*shock)\b/i,
      /\b(severe\s*allergic\s*reaction)\b/i,
      /\b(throat\s*swelling\s*and\s*rash)\b/i,
      /\b(gala\s*sooj\s*gaya\s*saas\s*nahi\s*aa\s*rahi)\b/i,
    ],
  },
  // 7. Trauma, Burns, Poisoning, Sepsis
  {
    category: "Trauma / Poisoning / Sepsis",
    patterns: [
      /\b(consumed\s*poison|poisoning|swallowed\s*chemicals)\b/i,
      /\b(zeher\s*(kha\s*liya|pi\s*liya))\b/i,
      /\b(severe\s*head\s*injury\s*with\s*bleeding)\b/i,
      /\b(head\s*trauma\s*vomiting)\b/i,
      /\b(third\s*degree\s*burn|severe\s*burns)\b/i,
      /\b(stab\s*wound|gunshot\s*wound)\b/i,
    ],
  },
];

/**
 * Evaluates symptoms against all red-flag triggers.
 */
export function checkRedFlags(symptoms: string): RedFlagMatch {
  if (!symptoms || typeof symptoms !== "string") {
    return { isRedFlag: false };
  }

  const normalized = symptoms.trim().toLowerCase();

  for (const group of RED_FLAG_RULES) {
    for (const pattern of group.patterns) {
      if (pattern.test(normalized)) {
        return {
          isRedFlag: true,
          category: group.category,
          trigger: pattern.source,
        };
      }
    }
  }

  return { isRedFlag: false };
}

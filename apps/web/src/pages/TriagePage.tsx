import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient } from "../api/client.js";
import {
  Sparkles,
  AlertOctagon,
  ShieldAlert,
  ArrowRight,
  PhoneCall,
  Info,
  CheckCircle2,
  Stethoscope,
  Heart,
  Brain,
  Bone,
  Baby,
  Eye,
  RefreshCw,
} from "lucide-react";
import type { TriageResult } from "@medicare360/shared";

const COMMON_PRESETS = [
  {
    label: "Mild headache & tiredness",
    text: "Mild headache, feeling tired and slight neck stiffness since yesterday",
  },
  {
    label: "Knee joint pain after running",
    text: "Sharp knee joint pain, swelling and difficulty bending leg after running",
  },
  {
    label: "Skin rash with itching",
    text: "Red itchy skin rash with small bumps spreading on forearms",
  },
  {
    label: "Child fever & cough",
    text: "My 3-year-old child has runny nose, cough and mild fever of 100°F",
    age: 3,
  },
  {
    label: "Chest pain & sweating (EMERGENCY TEST)",
    text: "Severe crushing chest pain radiating to left arm and sweating profusely",
  },
];

const DEPT_ICONS: Record<string, React.ReactNode> = {
  Cardiology: <Heart size={28} color="#ef4444" />,
  Neurology: <Brain size={28} color="#8b5cf6" />,
  Orthopedics: <Bone size={28} color="#3b82f6" />,
  Pediatrics: <Baby size={28} color="#f59e0b" />,
  Dermatology: <Sparkles size={28} color="#ec4899" />,
  "General Medicine": <Stethoscope size={28} color="#059669" />,
  "Gynecology & Obstetrics": <Heart size={28} color="#f43f5e" />,
  Ophthalmology: <Eye size={28} color="#06b6d4" />,
};

export const TriagePage: React.FC = () => {
  const navigate = useNavigate();

  const [symptoms, setSymptoms] = useState("");
  const [language, setLanguage] = useState<"en" | "hi" | "hinglish">("en");
  const [age, setAge] = useState<string>("");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER" | "">("");

  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim() || symptoms.trim().length < 3) {
      setErrorMsg("Please describe your symptoms in at least 3 characters.");
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setResult(null);

    try {
      const payload = {
        symptoms: symptoms.trim(),
        language,
        ...(age ? { age: parseInt(age, 10) } : {}),
        ...(gender ? { gender } : {}),
      };

      const res = await apiClient.post("/triage/assess", payload);
      if (res.data?.success) {
        setResult(res.data.data);
      } else {
        setErrorMsg("Failed to assess symptoms. Please try again.");
      }
    } catch {
      setErrorMsg("An error occurred during triage analysis. Please consult a doctor directly.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleApplyPreset = (preset: { text: string; age?: number }) => {
    setSymptoms(preset.text);
    if (preset.age) {
      setAge(String(preset.age));
    }
  };

  const handleReset = () => {
    setResult(null);
    setSymptoms("");
    setErrorMsg(null);
  };

  return (
    <div style={{ background: "var(--bg-main)", minHeight: "100vh", padding: "2.5rem 0" }}>
      <div className="container" style={{ maxWidth: "860px" }}>
        {/* Header Title & Intro */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.4rem 1rem",
              borderRadius: "999px",
              background: "rgba(5, 150, 105, 0.1)",
              color: "#059669",
              fontSize: "0.85rem",
              fontWeight: 700,
              marginBottom: "0.75rem",
            }}
          >
            <Sparkles size={16} />
            <span>AI-Assisted Symptom Navigator</span>
          </div>
          <h1 style={{ fontSize: "2.25rem", fontWeight: 800, margin: "0 0 0.5rem 0" }}>
            Not Sure Which Doctor to Consult?
          </h1>
          <p
            style={{
              fontSize: "1rem",
              color: "var(--text-secondary)",
              maxWidth: "600px",
              margin: "0 auto",
              lineHeight: 1.6,
            }}
          >
            Describe what you are experiencing in plain words (English, Hindi, or Hinglish). Our
            clinical triage assistant routes you to the most suitable department specialist.
          </p>
        </div>

        {/* Safety Banner */}
        <div
          style={{
            background: "rgba(239, 68, 68, 0.08)",
            border: "1px solid rgba(239, 68, 68, 0.25)",
            borderRadius: "12px",
            padding: "1rem 1.25rem",
            display: "flex",
            alignItems: "center",
            gap: "0.85rem",
            marginBottom: "2rem",
          }}
        >
          <ShieldAlert size={24} color="#ef4444" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: "0.85rem", color: "var(--text-primary)", lineHeight: 1.5 }}>
            <strong>Emergency Clinical Notice:</strong> If you or someone with you has crushing
            chest pain, difficulty breathing, slurred speech, sudden paralysis, or profuse bleeding,
            do NOT use this form. Call National Ambulance <strong>108</strong> immediately.
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* RESULT VIEW: EMERGENCY RED-FLAG TAKEOVER                      */}
        {/* ------------------------------------------------------------- */}
        {result && result.isRedFlag && (
          <div
            className="card"
            style={{
              padding: "2rem",
              border: "2px solid #ef4444",
              background:
                "linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(239, 68, 68, 0.02) 100%)",
              boxShadow: "0 10px 25px rgba(239, 68, 68, 0.15)",
              marginBottom: "2rem",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "1rem",
                marginBottom: "1.25rem",
              }}
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "14px",
                  background: "#ef4444",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 4px 14px rgba(239, 68, 68, 0.4)",
                }}
              >
                <AlertOctagon size={32} />
              </div>
              <div>
                <span
                  style={{
                    background: "#ef4444",
                    color: "#ffffff",
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    padding: "0.25rem 0.6rem",
                    borderRadius: "6px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  CRITICAL EMERGENCY DETECTED
                </span>
                <h2
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 800,
                    margin: "0.35rem 0 0 0",
                    color: "#ef4444",
                  }}
                >
                  Immediate Medical Attention Required
                </h2>
              </div>
            </div>

            <div
              style={{
                background: "var(--bg-card)",
                padding: "1.25rem",
                borderRadius: "10px",
                marginBottom: "1.5rem",
                border: "1px solid var(--border-color)",
              }}
            >
              <div style={{ fontWeight: 700, color: "#ef4444", marginBottom: "0.35rem" }}>
                Trigger: {result.redFlagTrigger || "Life-Threatening Red Flag"}
              </div>
              <p style={{ margin: 0, fontSize: "0.95rem", lineHeight: 1.6 }}>{result.reasoning}</p>
            </div>

            {/* Direct Dial Emergency Buttons */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "1rem",
                marginBottom: "1.5rem",
              }}
            >
              <a
                href={`tel:${result.emergencyContacts.nationalAmbulance}`}
                className="btn btn-primary"
                style={{
                  background: "#ef4444",
                  borderColor: "#ef4444",
                  padding: "0.85rem",
                  fontSize: "1rem",
                  fontWeight: 700,
                  justifyContent: "center",
                }}
              >
                <PhoneCall size={18} />
                <span>Call Ambulance (108)</span>
              </a>
              <a
                href={`tel:${result.emergencyContacts.hospitalEmergency}`}
                className="btn btn-secondary"
                style={{
                  padding: "0.85rem",
                  fontSize: "1rem",
                  fontWeight: 700,
                  justifyContent: "center",
                  borderColor: "#ef4444",
                  color: "#ef4444",
                }}
              >
                <PhoneCall size={18} />
                <span>MediCare ER Desk</span>
              </a>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "1rem",
              }}
            >
              <div
                style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontStyle: "italic" }}
              >
                {result.disclaimer}
              </div>
              <button
                onClick={handleReset}
                className="btn btn-secondary"
                style={{ fontSize: "0.85rem" }}
              >
                <RefreshCw size={14} />
                <span>Start New Triage</span>
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* RESULT VIEW: ROUTINE / URGENT RECOMMENDATION                  */}
        {/* ------------------------------------------------------------- */}
        {result && !result.isRedFlag && (
          <div
            className="card"
            style={{
              padding: "2rem",
              border: result.urgency === "URGENT" ? "2px solid #f59e0b" : "2px solid #059669",
              background: "var(--bg-card)",
              boxShadow: "0 10px 25px rgba(0, 0, 0, 0.05)",
              marginBottom: "2rem",
            }}
          >
            {/* Urgency Badge & Suggested Department */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                flexWrap: "wrap",
                gap: "1rem",
                marginBottom: "1.5rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                <div
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "14px",
                    background: "var(--bg-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  {DEPT_ICONS[result.suggestedDepartment] || (
                    <Stethoscope size={28} color="#059669" />
                  )}
                </div>
                <div>
                  <div
                    style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-secondary)" }}
                  >
                    RECOMMENDED CLINICAL SPECIALTY
                  </div>
                  <h2 style={{ fontSize: "1.65rem", fontWeight: 800, margin: "0.2rem 0 0 0" }}>
                    {result.suggestedDepartment}
                  </h2>
                </div>
              </div>

              <span
                className="badge"
                style={{
                  padding: "0.35rem 0.85rem",
                  fontSize: "0.8rem",
                  fontWeight: 800,
                  borderRadius: "8px",
                  background:
                    result.urgency === "URGENT"
                      ? "rgba(245, 158, 11, 0.15)"
                      : "rgba(5, 150, 105, 0.15)",
                  color: result.urgency === "URGENT" ? "#f59e0b" : "#059669",
                }}
              >
                {result.urgency === "URGENT" ? "⚠️ URGENT CONSULTATION" : "✅ ROUTINE OUTPATIENT"}
              </span>
            </div>

            {/* Clinical Reasoning */}
            <div
              style={{
                background: "var(--bg-surface-subtle)",
                padding: "1.25rem",
                borderRadius: "10px",
                marginBottom: "1.5rem",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: "0.35rem" }}>
                Clinical Rationale:
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.95rem",
                  lineHeight: 1.6,
                  color: "var(--text-primary)",
                }}
              >
                {result.reasoning}
              </p>
            </div>

            {/* Follow-Up Questions */}
            {result.followUpQuestions && result.followUpQuestions.length > 0 && (
              <div style={{ marginBottom: "1.75rem" }}>
                <div
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    color: "var(--text-secondary)",
                    marginBottom: "0.5rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  Key Points to Discuss with Your Doctor:
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  {result.followUpQuestions.map((q, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "0.5rem",
                        fontSize: "0.9rem",
                        color: "var(--text-primary)",
                      }}
                    >
                      <CheckCircle2
                        size={16}
                        color="#059669"
                        style={{ flexShrink: 0, marginTop: "2px" }}
                      />
                      <span>{q}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Direct Booking CTA */}
            <div
              style={{
                display: "flex",
                gap: "1rem",
                flexWrap: "wrap",
                alignItems: "center",
                paddingTop: "1.25rem",
                borderTop: "1px solid var(--border-color)",
              }}
            >
              <button
                onClick={() =>
                  navigate(
                    `/doctors?department=${
                      result.departmentSlug ||
                      result.suggestedDepartment.toLowerCase().replace(/\s+/g, "-")
                    }`
                  )
                }
                className="btn btn-primary"
                style={{ padding: "0.8rem 1.5rem", fontSize: "0.95rem", fontWeight: 700 }}
              >
                <span>Find {result.suggestedDepartment} Specialists</span>
                <ArrowRight size={18} />
              </button>

              <button
                onClick={handleReset}
                className="btn btn-secondary"
                style={{ padding: "0.8rem 1.25rem" }}
              >
                <RefreshCw size={15} />
                <span>Check Other Symptoms</span>
              </button>
            </div>

            {/* Disclaimer */}
            <div
              style={{
                marginTop: "1.25rem",
                fontSize: "0.75rem",
                color: "var(--text-secondary)",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              <Info size={14} style={{ flexShrink: 0 }} />
              <span>{result.disclaimer}</span>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* INPUT FORM                                                    */}
        {/* ------------------------------------------------------------- */}
        <div className="card" style={{ padding: "2rem" }}>
          <form onSubmit={handleSubmit}>
            {/* Language & Metadata row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "1rem",
                marginBottom: "1.25rem",
              }}
            >
              <div>
                <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                  Consultation Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as "en" | "hi" | "hinglish")}
                  className="form-input"
                  style={{ width: "100%", padding: "0.6rem 0.85rem" }}
                >
                  <option value="en">English</option>
                  <option value="hinglish">Hinglish (Hindi in English Script)</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                  Patient Age (Optional)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 28"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="form-input"
                  min="0"
                  max="120"
                  style={{ width: "100%", padding: "0.6rem 0.85rem" }}
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                  Gender (Optional)
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE" | "OTHER" | "")}
                  className="form-input"
                  style={{ width: "100%", padding: "0.6rem 0.85rem" }}
                >
                  <option value="">Prefer not to say</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            {/* Quick preset chips */}
            <div style={{ marginBottom: "1.25rem" }}>
              <div
                style={{
                  fontSize: "0.8rem",
                  color: "var(--text-secondary)",
                  marginBottom: "0.4rem",
                  fontWeight: 600,
                }}
              >
                Try Common Examples:
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {COMMON_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    style={{
                      background: "var(--bg-surface-subtle)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "999px",
                      padding: "0.3rem 0.75rem",
                      fontSize: "0.75rem",
                      cursor: "pointer",
                      color: "var(--text-primary)",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Symptoms text area */}
            <div style={{ marginBottom: "1.5rem" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "0.4rem",
                }}
              >
                <label
                  className="form-label"
                  style={{ fontSize: "0.875rem", fontWeight: 700, margin: 0 }}
                >
                  Describe What You Are Feeling *
                </label>
                <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  {symptoms.length} / 2000 chars
                </span>
              </div>
              <textarea
                rows={4}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Example: I've had continuous knee pain and mild swelling for three days, especially painful when climbing stairs..."
                className="form-input"
                style={{
                  width: "100%",
                  padding: "0.85rem",
                  fontSize: "0.95rem",
                  lineHeight: 1.5,
                  resize: "vertical",
                }}
                maxLength={2000}
              />
            </div>

            {errorMsg && (
              <div
                style={{
                  padding: "0.75rem 1rem",
                  background: "rgba(239, 68, 68, 0.1)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                  borderRadius: "8px",
                  color: "#ef4444",
                  fontSize: "0.875rem",
                  marginBottom: "1.25rem",
                }}
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || symptoms.trim().length < 3}
              className="btn btn-primary"
              style={{
                width: "100%",
                padding: "0.9rem",
                fontSize: "1rem",
                fontWeight: 700,
                justifyContent: "center",
                boxShadow: "0 4px 14px rgba(5, 150, 105, 0.25)",
              }}
            >
              {isLoading ? (
                <>
                  <RefreshCw size={18} className="animate-spin" />
                  <span>Evaluating Clinical Presentation...</span>
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  <span>Evaluate Symptoms with AI Triage</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Informational Footer */}
        <div
          style={{
            textAlign: "center",
            marginTop: "2rem",
            color: "var(--text-secondary)",
            fontSize: "0.8rem",
          }}
        >
          <span>Already know which specialist you need? </span>
          <Link to="/doctors" style={{ color: "#059669", fontWeight: 600 }}>
            Browse All Hospital Doctors Directly &rarr;
          </Link>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from "react";
import { apiClient } from "../../api/client.js";
import { FileText, ShieldCheck, Download, Trash2, Lock, Key } from "lucide-react";

interface TimelineRecord {
  type: string;
  title?: string;
  diagnosis?: string;
  timestamp?: string;
  createdAt?: string;
  prescriptionId?: string;
  notes?: string;
  vitals?: {
    bloodPressure?: string;
    pulseRate?: number;
    temperatureF?: number;
    spo2?: number;
  };
}

interface ConsentItem {
  id: string;
  accessCode: string;
  expiresAt: string;
}

export const MedicalTimelinePage: React.FC = () => {
  const [timeline, setTimeline] = useState<TimelineRecord[]>([]);
  const [consents, setConsents] = useState<ConsentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"TIMELINE" | "CONSENT">("TIMELINE");

  // Create consent modal
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [validDays, setValidDays] = useState(7);
  const [createdShareCode, setCreatedShareCode] = useState<string | null>(null);

  const fetchTimeline = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get("/patients/me/timeline");
      if (res.data?.success) {
        setTimeline(res.data.data.timeline || []);
      }
    } catch (err) {
      console.error("Failed to fetch timeline", err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchConsents = async () => {
    try {
      const res = await apiClient.get("/clinical/consents");
      if (res.data?.success) {
        setConsents(res.data.data.consents || []);
      }
    } catch {
      // Ignored if empty
    }
  };

  useEffect(() => {
    void fetchTimeline();
    void fetchConsents();
  }, []);

  const handleCreateConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiClient.post("/clinical/consents/shares", {
        expiresInDays: validDays,
      });
      if (res.data?.success) {
        setCreatedShareCode(res.data.data.accessCode);
        await fetchConsents();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Failed to generate consent grant.");
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    try {
      const res = await apiClient.post(`/clinical/consents/${consentId}/revoke`);
      if (res.data?.success) {
        await fetchConsents();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Failed to revoke consent.");
    }
  };

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container">
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginBottom: "2rem",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "0.5rem",
              }}
            >
              <span className="badge badge-success">
                <ShieldCheck size={12} /> DPDP Act 2023 Compliant
              </span>
              <span className="badge badge-info">Zero-Trust Medical Mesh</span>
            </div>
            <h1
              style={{
                fontSize: "2rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "0.25rem",
              }}
            >
              Medical Records & Timeline
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
              Unified chronological health history with consent-gated physician access control.
            </p>
          </div>

          <button onClick={() => setIsShareModalOpen(true)} className="btn btn-primary">
            <Key size={16} />
            <span>Generate Doctor Access Grant</span>
          </button>
        </div>

        {/* Tab Controls */}
        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            marginBottom: "2rem",
            borderBottom: "1px solid var(--border-light)",
            paddingBottom: "0.75rem",
          }}
        >
          <button
            onClick={() => setActiveTab("TIMELINE")}
            className={
              activeTab === "TIMELINE" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"
            }
          >
            Clinical Timeline ({timeline.length})
          </button>
          <button
            onClick={() => setActiveTab("CONSENT")}
            className={
              activeTab === "CONSENT" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"
            }
          >
            Active Consent Grants ({consents.length})
          </button>
        </div>

        {/* TAB 1: TIMELINE */}
        {activeTab === "TIMELINE" && (
          <div>
            {isLoading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {[1, 2, 3].map((n) => (
                  <div key={n} className="card skeleton" style={{ height: "140px" }} />
                ))}
              </div>
            ) : timeline.length === 0 ? (
              <div className="card" style={{ textAlign: "center", padding: "3.5rem 1.5rem" }}>
                <FileText
                  size={48}
                  style={{ color: "var(--text-muted)", margin: "0 auto 1rem auto" }}
                />
                <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "0.5rem" }}>
                  No Clinical Records Yet
                </h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
                  Your encounters, prescriptions, and lab test reports will appear here
                  chronologically once your first appointment concludes.
                </p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                {timeline.map((item, idx) => (
                  <div key={idx} className="card" style={{ padding: "1.5rem" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: "0.75rem",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                            marginBottom: "0.25rem",
                          }}
                        >
                          <span className="badge badge-emerald">{item.type}</span>
                          <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                            {new Date(
                              item.timestamp || item.createdAt || Date.now()
                            ).toLocaleDateString("en-IN", {
                              dateStyle: "medium",
                            })}
                          </span>
                        </div>
                        <h3
                          style={{
                            fontSize: "1.125rem",
                            fontWeight: 700,
                            color: "var(--text-main)",
                          }}
                        >
                          {item.title || item.diagnosis || "Medical Consultation Encounter"}
                        </h3>
                      </div>

                      {item.prescriptionId && (
                        <a
                          href={`/api/v1/clinical/prescriptions/${item.prescriptionId}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <Download size={14} />
                          <span>Prescription PDF</span>
                        </a>
                      )}
                    </div>

                    {item.notes && (
                      <p
                        style={{
                          fontSize: "0.875rem",
                          color: "var(--text-secondary)",
                          lineHeight: 1.5,
                        }}
                      >
                        {item.notes}
                      </p>
                    )}

                    {item.vitals && (
                      <div
                        style={{
                          marginTop: "0.75rem",
                          display: "flex",
                          gap: "1.5rem",
                          flexWrap: "wrap",
                          fontSize: "0.8125rem",
                          background: "var(--bg-surface-subtle)",
                          padding: "0.6rem 0.85rem",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        {item.vitals.bloodPressure && (
                          <span>
                            <strong>BP:</strong> {item.vitals.bloodPressure}
                          </span>
                        )}
                        {item.vitals.pulseRate != null && (
                          <span>
                            <strong>Pulse:</strong> {item.vitals.pulseRate} bpm
                          </span>
                        )}
                        {item.vitals.temperatureF != null && (
                          <span>
                            <strong>Temp:</strong> {item.vitals.temperatureF}°F
                          </span>
                        )}
                        {item.vitals.spo2 != null && (
                          <span>
                            <strong>SpO2:</strong> {item.vitals.spo2}%
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CONSENT SHARING */}
        {activeTab === "CONSENT" && (
          <div>
            <div
              style={{
                background: "var(--primary-50)",
                border: "1px solid var(--primary-200)",
                padding: "1rem 1.25rem",
                borderRadius: "var(--radius-md)",
                marginBottom: "1.5rem",
                fontSize: "0.875rem",
                color: "var(--primary-900)",
                lineHeight: 1.5,
              }}
            >
              <strong>Data Privacy Governance:</strong> Doctors cannot inspect your past medical
              records unless granted explicit access. You can revoke any active grant immediately
              with zero trace.
            </div>

            {consents.length === 0 ? (
              <div className="card" style={{ textAlign: "center", padding: "3rem 1.5rem" }}>
                <Lock
                  size={40}
                  style={{ color: "var(--text-muted)", margin: "0 auto 1rem auto" }}
                />
                <h3>No Active Consent Shares</h3>
                <p style={{ color: "var(--text-secondary)", marginTop: "0.5rem" }}>
                  Your medical records are currently private and sealed.
                </p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {consents.map((c) => (
                  <div
                    key={c.id}
                    className="card"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "1.25rem",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          marginBottom: "0.25rem",
                        }}
                      >
                        <span className="badge badge-success">ACTIVE GRANT</span>
                        <span style={{ fontWeight: 700, fontFamily: "monospace" }}>
                          Code: {c.accessCode}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                        Expires on:{" "}
                        {new Date(c.expiresAt).toLocaleDateString("en-IN", { dateStyle: "long" })}
                      </div>
                    </div>

                    <button
                      onClick={() => handleRevokeConsent(c.id)}
                      className="btn btn-danger btn-sm"
                    >
                      <Trash2 size={14} />
                      <span>Revoke Access</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Create Consent Modal */}
        {isShareModalOpen && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2 style={{ fontSize: "1.25rem", fontWeight: 800, marginBottom: "0.5rem" }}>
                Authorize Doctor Access Code
              </h2>
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "var(--text-secondary)",
                  marginBottom: "1.5rem",
                }}
              >
                Generate a secure, time-limited one-time authorization code for your consulting
                physician.
              </p>

              {createdShareCode ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "1.5rem",
                    background: "var(--primary-50)",
                    borderRadius: "var(--radius-md)",
                    marginBottom: "1.5rem",
                  }}
                >
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      color: "var(--primary-800)",
                      marginBottom: "0.5rem",
                      fontWeight: 700,
                    }}
                  >
                    Share This Access Code with Your Doctor:
                  </div>
                  <div
                    style={{
                      fontSize: "2rem",
                      fontWeight: 800,
                      fontFamily: "monospace",
                      color: "var(--primary-700)",
                    }}
                  >
                    {createdShareCode}
                  </div>
                  <div
                    style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.5rem" }}
                  >
                    Valid for {validDays} days. You can revoke it anytime.
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCreateConsent}>
                  <div className="form-group">
                    <label className="form-label">Access Duration (Days)</label>
                    <select
                      className="form-select"
                      value={validDays}
                      onChange={(e) => setValidDays(Number(e.target.value))}
                    >
                      <option value={1}>1 Day (Single Visit)</option>
                      <option value={7}>7 Days (Follow-up Period)</option>
                      <option value={30}>30 Days (Ongoing Treatment)</option>
                    </select>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: "0.75rem",
                      marginTop: "1.5rem",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setIsShareModalOpen(false)}
                      className="btn btn-secondary"
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                      Generate Code
                    </button>
                  </div>
                </form>
              )}

              {createdShareCode && (
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    onClick={() => {
                      setCreatedShareCode(null);
                      setIsShareModalOpen(false);
                    }}
                    className="btn btn-primary"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect } from "react";
import { apiClient } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.js";
import { Bell, CheckCircle2 } from "lucide-react";

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();

  const [preferences, setPreferences] = useState({
    sms: true,
    whatsapp: true,
    inApp: true,
    email: true,
  });

  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [patientData, setPatientData] = useState<{
    bloodGroup?: string;
    allergies?: string[];
    chronicConditions?: string[];
  } | null>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await apiClient.get("/auth/me");
        if (res.data?.success && res.data.data.patient) {
          setPatientData(res.data.data.patient);
        }
      } catch {
        // Fallback
      }
    };
    void fetchProfile();
  }, []);

  useEffect(() => {
    const fetchPrefs = async () => {
      try {
        const res = await apiClient.get("/notifications/preferences");
        const pref = res.data?.data?.preference ?? res.data?.data;
        if (res.data?.success && pref && typeof pref === "object") {
          setPreferences((prev) => ({
            sms: typeof pref.sms === "boolean" ? pref.sms : prev.sms,
            whatsapp: typeof pref.whatsapp === "boolean" ? pref.whatsapp : prev.whatsapp,
            inApp: typeof pref.inApp === "boolean" ? pref.inApp : prev.inApp,
            email: typeof pref.email === "boolean" ? pref.email : prev.email,
          }));
        }
      } catch {
        // Fallback to default
      }
    };
    void fetchPrefs();
  }, []);

  const handleToggle = async (channel: "sms" | "whatsapp" | "inApp" | "email") => {
    const updated = { ...preferences, [channel]: !preferences[channel] };
    setPreferences(updated);
    setIsSavingPrefs(true);
    setSuccessMsg(null);

    try {
      await apiClient.put("/notifications/preferences", updated);
      setSuccessMsg("Notification preferences updated successfully.");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch {
      // Revert if error
      setPreferences(preferences);
    } finally {
      setIsSavingPrefs(false);
    }
  };

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container" style={{ maxWidth: "760px" }}>
        <h1
          style={{
            fontSize: "2rem",
            fontWeight: 800,
            color: "var(--text-main)",
            marginBottom: "0.25rem",
          }}
        >
          {user?.role === "PATIENT" ? "Patient Profile & Settings" : "Account Profile & Settings"}
        </h1>
        <p
          style={{ color: "var(--text-secondary)", fontSize: "0.9375rem", marginBottom: "2.5rem" }}
        >
          Manage your personal details and communication preferences.
        </p>

        {/* User Card */}
        <div className="card" style={{ padding: "1.75rem", marginBottom: "2rem" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "1.25rem",
              marginBottom: "1.5rem",
            }}
          >
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                background: "var(--primary-100)",
                color: "var(--primary-700)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.5rem",
                fontWeight: 800,
              }}
            >
              {user?.fullName?.charAt(0) || "P"}
            </div>
            <div>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--text-main)" }}>
                {user?.fullName || "Patient"}
              </h2>
              <div style={{ fontSize: "0.875rem", color: "var(--text-muted)" }}>{user?.email}</div>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.35rem" }}>
                <span className="badge badge-success">
                  {user?.role === "PATIENT" ? "Active Patient" : "Active Staff"}
                </span>
                <span className="badge badge-info">{user?.role}</span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "1rem",
              borderTop: "1px solid var(--border-light)",
              paddingTop: "1.25rem",
              fontSize: "0.875rem",
            }}
          >
            <div>
              <span style={{ color: "var(--text-muted)", display: "block" }}>Phone Number:</span>
              <span style={{ fontWeight: 600 }}>{user?.phone || "Not recorded"}</span>
            </div>
            {user?.role === "PATIENT" && (
              <>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Blood Group:</span>
                  <span style={{ fontWeight: 600 }}>
                    {patientData?.bloodGroup || "Not recorded"}
                  </span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>
                    Documented Allergies:
                  </span>
                  <span
                    style={{
                      fontWeight: 600,
                      color:
                        patientData?.allergies && patientData.allergies.length > 0
                          ? "var(--status-danger-text)"
                          : "inherit",
                    }}
                  >
                    {patientData?.allergies && patientData.allergies.length > 0
                      ? patientData.allergies.join(", ")
                      : "Not recorded"}
                  </span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>
                    Chronic Conditions:
                  </span>
                  <span style={{ fontWeight: 600 }}>
                    {patientData?.chronicConditions && patientData.chronicConditions.length > 0
                      ? patientData.chronicConditions.join(", ")
                      : "Not recorded"}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Communication Preferences Card */}
        <div className="card" style={{ padding: "1.75rem" }}>
          <div
            style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}
          >
            <Bell size={20} style={{ color: "var(--primary-600)" }} />
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--text-main)" }}>
              Communication & Reminder Channels
            </h2>
          </div>
          <p
            style={{ fontSize: "0.875rem", color: "var(--text-secondary)", marginBottom: "1.5rem" }}
          >
            Control where MediCare 360 sends 24h & 1h appointment reminders, live OPD queue alerts,
            and digital prescriptions.
          </p>

          {successMsg && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                padding: "0.75rem",
                background: "var(--status-success-bg)",
                color: "var(--status-success-text)",
                borderRadius: "var(--radius-md)",
                marginBottom: "1.25rem",
                fontSize: "0.875rem",
              }}
            >
              <CheckCircle2 size={16} />
              <span>{successMsg}</span>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {[
              {
                id: "whatsapp",
                title: "WhatsApp Alerts",
                desc: "Instant prescription links, booking QR codes, and 'You are next' waiting alerts.",
              },
              {
                id: "sms",
                title: "SMS Reminders",
                desc: "Emergency schedule changes, 24-hour reminders, and token updates.",
              },
              {
                id: "inApp",
                title: "Live In-App WebSocket Push",
                desc: "Real-time doctor chamber updates directly on your open browser or mobile view.",
              },
              {
                id: "email",
                title: "Email Receipts & Invoices",
                desc: "Itemized tax invoices with downloadable PDF attachments.",
              },
            ].map((channel) => {
              const isEnabled = Boolean(preferences?.[channel.id as keyof typeof preferences]);
              return (
                <div
                  key={channel.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "1rem",
                    borderRadius: "var(--radius-md)",
                    background: "var(--bg-surface-subtle)",
                  }}
                >
                  <div>
                    <div
                      style={{ fontWeight: 700, color: "var(--text-main)", fontSize: "0.9375rem" }}
                    >
                      {channel.title}
                    </div>
                    <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                      {channel.desc}
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      handleToggle(channel.id as "sms" | "whatsapp" | "inApp" | "email")
                    }
                    className={`btn btn-sm ${isEnabled ? "btn-primary" : "btn-secondary"}`}
                    disabled={isSavingPrefs}
                  >
                    {isEnabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

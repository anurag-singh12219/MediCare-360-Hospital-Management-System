import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiClient } from "../../api/client.js";
import { useSocket } from "../../context/SocketContext.js";
import { Clock, Activity, CheckCircle2, Bell, RefreshCw, Users } from "lucide-react";

interface AppointmentSummary {
  id: string;
  status: string;
  doctor?: {
    user?: {
      fullName: string;
    };
  };
}

interface LiveQueueStatus {
  tokenNumber: number;
  status: string;
  doctorName: string;
  departmentName: string;
  currentToken: number | null;
  patientsAhead: number;
  estimatedWaitMinutes: number;
}

export const LiveQueuePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const appointmentIdParam = searchParams.get("appointmentId");

  const { socket, isConnected } = useSocket();

  const [activeAppointment, setActiveAppointment] = useState<AppointmentSummary | null>(null);
  const [queueData, setQueueData] = useState<LiveQueueStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);

  // Load patient's upcoming appointments to find today's active one
  const loadActiveQueueState = async () => {
    setIsLoading(true);
    try {
      if (appointmentIdParam) {
        // Public lookup
        const res = await apiClient.get(`/queue/${appointmentIdParam}`);
        if (res.data?.success) {
          setQueueData(res.data.data);
        }
      } else {
        // Authenticated patient check
        const res = await apiClient.get("/appointments/me");
        if (res.data?.success) {
          const list = res.data.data.appointments || [];
          // Find first confirmed or checked-in appointment
          const active = list.find((a: AppointmentSummary) =>
            ["BOOKED", "CHECKED_IN", "IN_CONSULT"].includes(a.status)
          );
          if (active) {
            setActiveAppointment(active);
            // Fetch queue status for this appointment
            try {
              const qRes = await apiClient.get(`/queue/${active.id}`);
              if (qRes.data?.success) {
                setQueueData(qRes.data.data);
              }
            } catch {
              // Not checked in yet
              setQueueData(null);
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to load queue data", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadActiveQueueState();
    if (!appointmentIdParam) return;
    const interval = setInterval(() => {
      void loadActiveQueueState();
    }, 10000);
    return () => clearInterval(interval);
  }, [appointmentIdParam]);

  // Real-time socket event subscription
  useEffect(() => {
    if (!socket) return;

    const appointmentId = appointmentIdParam || activeAppointment?.id;
    if (appointmentId) {
      socket.emit("queue:join", { appointmentId });
    }

    const handleQueueUpdate = (data: { tokenNumber: number }) => {
      setLiveAlert(`Queue Update: Now serving Token #${data.tokenNumber}`);
      void loadActiveQueueState();
    };

    const handleYouAreNext = () => {
      setLiveAlert("🚨 You are next! Please proceed towards Doctor's Chamber.");
    };

    const handleConsultStarted = (data: { tokenNumber: number }) => {
      if (data.tokenNumber === queueData?.tokenNumber) {
        setLiveAlert("Your consultation has started with the physician.");
      }
      void loadActiveQueueState();
    };

    socket.on("queue:ticket_called", handleQueueUpdate);
    socket.on("queue:ticket_started", handleConsultStarted);
    socket.on("queue:ticket_update", handleQueueUpdate);
    socket.on("queue.you_are_next", handleYouAreNext);

    return () => {
      if (appointmentId) {
        socket.emit("queue:leave", { appointmentId });
      }
      socket.off("queue:ticket_called", handleQueueUpdate);
      socket.off("queue:ticket_started", handleConsultStarted);
      socket.off("queue:ticket_update", handleQueueUpdate);
      socket.off("queue.you_are_next", handleYouAreNext);
    };
  }, [socket, appointmentIdParam, activeAppointment?.id, queueData?.tokenNumber]);

  // Check In to get token
  const handleCheckIn = async () => {
    if (!activeAppointment) return;
    setIsCheckingIn(true);
    try {
      const res = await apiClient.post("/queue/check-in", {
        appointmentId: activeAppointment.id,
      });
      if (res.data?.success) {
        setLiveAlert(`Checked In! Your assigned token is #${res.data.data.tokenNumber}`);
        await loadActiveQueueState();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Check-in failed.");
    } finally {
      setIsCheckingIn(false);
    }
  };

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container" style={{ maxWidth: "760px" }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.35rem 0.85rem",
              borderRadius: "var(--radius-full)",
              background: isConnected ? "var(--primary-100)" : "var(--status-warning-bg)",
              color: isConnected ? "var(--primary-800)" : "var(--status-warning-text)",
              fontSize: "0.8125rem",
              fontWeight: 700,
              marginBottom: "1rem",
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: isConnected ? "#10b981" : "#f59e0b",
              }}
            />
            <span>
              {isConnected ? "Live Socket.IO Mesh Connected" : "Connecting to Live Queue..."}
            </span>
          </div>

          <h1
            style={{
              fontSize: "2.25rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.5rem",
            }}
          >
            Live OPD Queue Tracker
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "1rem" }}>
            Real-time outpatient state synchronization powered by MediCare 360 Event Bus
          </p>
        </div>

        {/* Live Notification Alert Banner */}
        {liveAlert && (
          <div
            style={{
              padding: "1rem 1.25rem",
              borderRadius: "var(--radius-md)",
              background: "var(--primary-50)",
              border: "1.5px solid var(--primary-500)",
              color: "var(--primary-800)",
              marginBottom: "1.5rem",
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              fontWeight: 700,
              animation: "fadeIn 200ms ease-out",
            }}
          >
            <Bell size={20} style={{ color: "var(--primary-600)", flexShrink: 0 }} />
            <span>{liveAlert}</span>
          </div>
        )}

        {isLoading ? (
          <div className="card skeleton" style={{ height: "320px", borderRadius: "16px" }} />
        ) : !activeAppointment && !queueData ? (
          <div className="card" style={{ textAlign: "center", padding: "3.5rem 1.5rem" }}>
            <Activity
              size={48}
              style={{ color: "var(--text-muted)", margin: "0 auto 1rem auto" }}
            />
            <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "0.5rem" }}>
              No Active OPD Visit for Today
            </h2>
            <p
              style={{
                color: "var(--text-secondary)",
                marginBottom: "1.5rem",
                fontSize: "0.9375rem",
              }}
            >
              You don't have an upcoming appointment scheduled today. Book a doctor visit to track
              your live queue.
            </p>
            <Link to="/doctors" className="btn btn-primary">
              Book Appointment
            </Link>
          </div>
        ) : !queueData ? (
          /* Checked in Needed Card */
          <div className="card" style={{ padding: "2.5rem 2rem", textAlign: "center" }}>
            <h2
              style={{
                fontSize: "1.375rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "0.75rem",
              }}
            >
              Ready for Your Consultation?
            </h2>
            <p
              style={{
                color: "var(--text-secondary)",
                marginBottom: "1.75rem",
                fontSize: "0.9375rem",
                lineHeight: 1.6,
              }}
            >
              You have a confirmed appointment with{" "}
              <strong>{activeAppointment?.doctor?.user?.fullName || "Senior Specialist"}</strong>.
              Click Check-In below to generate your sequential OPD token.
            </p>

            <button
              onClick={handleCheckIn}
              disabled={isCheckingIn}
              className="btn btn-primary btn-lg"
              style={{ padding: "0.85rem 2rem", fontSize: "1.0625rem" }}
            >
              <CheckCircle2 size={20} />
              <span>{isCheckingIn ? "Generating Token..." : "Check In & Get Queue Token"}</span>
            </button>
          </div>
        ) : (
          /* Live Queue Status Display Board */
          <div
            className="card"
            style={{
              padding: "2rem",
              boxShadow: "var(--shadow-xl)",
              border: "1.5px solid var(--primary-200)",
            }}
          >
            {/* Top Doctor Info */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "2rem",
                borderBottom: "1px solid var(--border-light)",
                paddingBottom: "1rem",
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    textTransform: "uppercase",
                    fontWeight: 700,
                  }}
                >
                  Consulting Physician
                </span>
                <h2 style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--text-main)" }}>
                  {queueData.doctorName}
                </h2>
                <div
                  style={{ fontSize: "0.8125rem", color: "var(--primary-700)", fontWeight: 600 }}
                >
                  {queueData.departmentName} • Chamber #302
                </div>
              </div>

              <button
                onClick={() => void loadActiveQueueState()}
                className="btn btn-secondary btn-sm"
                title="Refresh Queue State"
              >
                <RefreshCw size={14} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Big Numbers Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1.5rem",
                marginBottom: "2rem",
              }}
            >
              {/* Patient's Token */}
              <div
                style={{
                  background: "var(--primary-50)",
                  borderRadius: "var(--radius-lg)",
                  padding: "1.5rem",
                  textAlign: "center",
                  border: "1.5px solid var(--primary-300)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.8125rem",
                    fontWeight: 700,
                    color: "var(--primary-800)",
                    textTransform: "uppercase",
                  }}
                >
                  Your Token Number
                </div>
                <div
                  style={{
                    fontSize: "3.25rem",
                    fontWeight: 800,
                    color: "var(--primary-700)",
                    lineHeight: 1.1,
                    margin: "0.35rem 0",
                  }}
                >
                  #{queueData.tokenNumber}
                </div>
                <div className="badge badge-success">{queueData.status}</div>
              </div>

              {/* Current Serving Token */}
              <div
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderRadius: "var(--radius-lg)",
                  padding: "1.5rem",
                  textAlign: "center",
                  border: "1px solid var(--border-light)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.8125rem",
                    fontWeight: 700,
                    color: "var(--text-muted)",
                    textTransform: "uppercase",
                  }}
                >
                  Now In Consultation
                </div>
                <div
                  style={{
                    fontSize: "3.25rem",
                    fontWeight: 800,
                    color: "var(--text-main)",
                    lineHeight: 1.1,
                    margin: "0.35rem 0",
                  }}
                >
                  {queueData.currentToken ? `#${queueData.currentToken}` : "Starting"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>
                  Doctor Chamber Active
                </div>
              </div>
            </div>

            {/* Estimated Wait Strip */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1rem",
                padding: "1.25rem",
                background: "var(--bg-surface-subtle)",
                borderRadius: "var(--radius-md)",
                marginBottom: "1.75rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <Users size={20} style={{ color: "var(--primary-600)" }} />
                <div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Patients Ahead
                  </div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--text-main)" }}>
                    {queueData.patientsAhead}{" "}
                    {queueData.patientsAhead === 1 ? "patient" : "patients"}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <Clock size={20} style={{ color: "var(--primary-600)" }} />
                <div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Estimated Wait (Rolling Mean)
                  </div>
                  <div
                    style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--primary-700)" }}
                  >
                    ~{queueData.estimatedWaitMinutes} minutes
                  </div>
                </div>
              </div>
            </div>

            <p
              style={{
                fontSize: "0.8125rem",
                color: "var(--text-muted)",
                textAlign: "center",
                lineHeight: 1.5,
              }}
            >
              * Estimated wait is calculated dynamically from the doctor's last 20 consultations.
              You will receive an SMS and screen notification when your turn is next.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

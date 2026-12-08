import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../api/client.js";
import { Calendar, FileText, Activity, XCircle, Video } from "lucide-react";

interface Appointment {
  id: string;
  startAt: string;
  endAt: string;
  status: string;
  type: string;
  doctorId: string;
  doctor?: {
    id: string;
    specialization: string;
    user?: {
      fullName: string;
    };
  };
}

export const MyAppointmentsPage: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [filter, setFilter] = useState<"ALL" | "UPCOMING" | "PAST">("UPCOMING");
  const [isLoading, setIsLoading] = useState(true);
  const [cancelModalId, setCancelModalId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);

  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get("/appointments/me");
      if (res.data?.success) {
        setAppointments(res.data.data.appointments || []);
      }
    } catch (err) {
      console.error("Failed to load patient appointments", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchAppointments();
  }, []);

  const handleCancelAppointment = async () => {
    if (!cancelModalId) return;
    setIsCancelling(true);
    try {
      const res = await apiClient.post(`/appointments/${cancelModalId}/cancel`, {
        reason: cancelReason || "Cancelled by patient",
      });
      if (res.data?.success) {
        setCancelModalId(null);
        setCancelReason("");
        await fetchAppointments();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Failed to cancel appointment.");
    } finally {
      setIsCancelling(false);
    }
  };

  const filteredAppointments = appointments.filter((app) => {
    const isPast = new Date(app.startAt).getTime() < Date.now() || app.status === "COMPLETED";
    if (filter === "UPCOMING") return !isPast && app.status !== "CANCELLED";
    if (filter === "PAST") return isPast || app.status === "CANCELLED";
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "BOOKED":
        return <span className="badge badge-success">Confirmed</span>;
      case "HELD":
        return <span className="badge badge-warning">Hold Pending</span>;
      case "CHECKED_IN":
        return <span className="badge badge-info">Checked In (Lobby)</span>;
      case "IN_CONSULT":
        return <span className="badge badge-info">In Consultation</span>;
      case "COMPLETED":
        return <span className="badge badge-emerald">Completed</span>;
      case "CANCELLED":
        return <span className="badge badge-danger">Cancelled</span>;
      default:
        return <span className="badge">{status}</span>;
    }
  };

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container">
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
            <h1
              style={{
                fontSize: "2rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "0.25rem",
              }}
            >
              My Appointments
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
              View upcoming hospital visits, track OPD queues, download invoices, and manage
              schedules.
            </p>
          </div>
          <Link to="/doctors" className="btn btn-primary">
            <Calendar size={16} />
            <span>Book New Appointment</span>
          </Link>
        </div>

        {/* Filter Tabs */}
        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            marginBottom: "2rem",
            borderBottom: "1px solid var(--border-light)",
            paddingBottom: "0.75rem",
          }}
        >
          {[
            { id: "UPCOMING", label: "Upcoming Visits" },
            { id: "PAST", label: "Past & History" },
            { id: "ALL", label: "All Appointments" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as "ALL" | "UPCOMING" | "PAST")}
              className={filter === tab.id ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* List of Appointments */}
        {isLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {[1, 2, 3].map((n) => (
              <div key={n} className="card skeleton" style={{ height: "120px" }} />
            ))}
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="card" style={{ textAlign: "center", padding: "3.5rem 1.5rem" }}>
            <Calendar
              size={48}
              style={{ color: "var(--text-muted)", margin: "0 auto 1rem auto" }}
            />
            <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "0.5rem" }}>
              No Appointments Found
            </h3>
            <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
              You do not have any appointments in this view.
            </p>
            <Link to="/doctors" className="btn btn-primary">
              Book Doctor Consultation
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            {filteredAppointments.map((app) => {
              const startDate = new Date(app.startAt);
              const formattedDate = startDate.toLocaleDateString("en-IN", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "Asia/Kolkata",
              });
              const formattedTime = startDate.toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
                timeZone: "Asia/Kolkata",
              });

              const docName = app.doctor?.user?.fullName || "Senior Specialist";
              const specialization = app.doctor?.specialization || "Clinical Specialist";

              return (
                <div
                  key={app.id}
                  className="card"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "1.5rem",
                    padding: "1.5rem",
                  }}
                >
                  <div style={{ display: "flex", gap: "1.25rem", alignItems: "center" }}>
                    <div
                      style={{
                        padding: "1rem",
                        borderRadius: "var(--radius-md)",
                        background: "var(--primary-50)",
                        color: "var(--primary-800)",
                        textAlign: "center",
                        minWidth: "72px",
                      }}
                    >
                      <div
                        style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase" }}
                      >
                        {startDate.toLocaleDateString("en-IN", {
                          month: "short",
                          timeZone: "Asia/Kolkata",
                        })}
                      </div>
                      <div style={{ fontSize: "1.5rem", fontWeight: 800 }}>
                        {startDate.toLocaleDateString("en-IN", {
                          day: "numeric",
                          timeZone: "Asia/Kolkata",
                        })}
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.625rem",
                          marginBottom: "0.35rem",
                        }}
                      >
                        <h3
                          style={{
                            fontSize: "1.125rem",
                            fontWeight: 700,
                            color: "var(--text-main)",
                          }}
                        >
                          {docName}
                        </h3>
                        {getStatusBadge(app.status)}
                      </div>
                      <div
                        style={{
                          fontSize: "0.875rem",
                          color: "var(--primary-700)",
                          fontWeight: 600,
                        }}
                      >
                        {specialization}
                      </div>
                      <div
                        style={{
                          fontSize: "0.8125rem",
                          color: "var(--text-muted)",
                          marginTop: "0.25rem",
                        }}
                      >
                        {formattedDate} at {formattedTime} (IST) • Sector 44 OPD Chamber #302
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    {app.type === "TELE" &&
                      (app.status === "BOOKED" || app.status === "CONFIRMED") && (
                        <Link
                          to={`/teleconsult/${app.id || (app as unknown as { _id?: string })._id}`}
                          className="btn btn-primary btn-sm"
                          style={{
                            background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                            borderColor: "#0284c7",
                          }}
                        >
                          <Video size={15} />
                          <span>Join Video Room</span>
                        </Link>
                      )}

                    {app.status === "BOOKED" && app.type !== "TELE" && (
                      <Link to={`/portal/queue`} className="btn btn-primary btn-sm">
                        <Activity size={15} />
                        <span>Track Live Queue</span>
                      </Link>
                    )}

                    {app.status === "BOOKED" && (
                      <button
                        onClick={() => setCancelModalId(app.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ color: "var(--status-danger-text)" }}
                      >
                        <XCircle size={15} />
                        <span>Cancel</span>
                      </button>
                    )}

                    <Link to="/portal/timeline" className="btn btn-secondary btn-sm">
                      <FileText size={15} />
                      <span>Records</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Cancellation Confirmation Modal */}
        {cancelModalId && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  marginBottom: "0.75rem",
                  color: "var(--text-main)",
                }}
              >
                Cancel Appointment
              </h2>
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "var(--text-secondary)",
                  marginBottom: "1rem",
                }}
              >
                Are you sure you want to cancel this appointment?
              </p>

              <div
                style={{
                  background: "var(--status-warning-bg)",
                  color: "var(--status-warning-text)",
                  padding: "0.75rem",
                  borderRadius: "var(--radius-sm)",
                  fontSize: "0.8125rem",
                  marginBottom: "1.25rem",
                }}
              >
                <strong>Hospital Refund Policy:</strong> Cancellations &gt;24 hours prior receive
                100% gateway refund. Cancellations 2–24h receive 50% refund.
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reason">
                  Reason for Cancellation
                </label>
                <input
                  id="reason"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Personal emergency or schedule conflict"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "0.75rem",
                  marginTop: "1.5rem",
                }}
              >
                <button onClick={() => setCancelModalId(null)} className="btn btn-secondary">
                  Keep Appointment
                </button>
                <button
                  onClick={handleCancelAppointment}
                  disabled={isCancelling}
                  className="btn btn-danger"
                >
                  {isCancelling ? "Cancelling..." : "Confirm Cancellation"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

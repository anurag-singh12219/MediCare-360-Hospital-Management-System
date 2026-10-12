import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../api/client.js";
import { useSocket } from "../../context/SocketContext.js";
import {
  Users,
  UserPlus,
  CheckCircle,
  Clock,
  Search,
  Calendar,
  CreditCard,
  DollarSign,
  Download,
  Tv,
  Stethoscope,
  ShieldCheck,
} from "lucide-react";

interface AppointmentRow {
  _id: string;
  startAt: string;
  endAt: string;
  status: string;
  type: string;
  source: string;
  patientId?: {
    _id: string;
    gender?: string;
    bloodGroup?: string;
    userId?: {
      fullName?: string;
      email?: string;
      phone?: string;
    };
  };
  doctorId?: {
    _id: string;
    specialization: string;
    consultationFee: number;
    userId?: {
      fullName?: string;
    };
  };
}

interface DoctorRosterItem {
  _id: string;
  specialization: string;
  consultationFee: number;
  slotDurationMin: number;
  userId?: {
    fullName?: string;
    phone?: string;
  };
  departmentId?: {
    _id: string;
    name: string;
  };
}

interface DepartmentItem {
  _id: string;
  name: string;
  slug: string;
}

export const ReceptionDeskPage: React.FC = () => {
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState<"CHECKIN" | "WALKIN" | "ROSTER">("CHECKIN");

  // Check-in state
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingAppointments, setIsLoadingAppointments] = useState(true);
  const [checkedInToken, setCheckedInToken] = useState<{
    tokenNumber: number;
    patientName: string;
  } | null>(null);

  // Walk-in form state
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [doctors, setDoctors] = useState<DoctorRosterItem[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [walkinPatient, setWalkinPatient] = useState({
    fullName: "",
    phone: "",
    email: "",
    gender: "MALE",
    bloodGroup: "O+",
    reason: "General Consultation",
  });
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD">("CASH");
  const [isSubmittingWalkin, setIsSubmittingWalkin] = useState(false);
  const [walkinSuccessData, setWalkinSuccessData] = useState<{
    appointmentId: string;
    tokenNumber?: number;
    invoiceNumber?: string;
  } | null>(null);

  // Fetch today's booked appointments
  const fetchAppointments = useCallback(async () => {
    setIsLoadingAppointments(true);
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const res = await apiClient.get(`/appointments?limit=50&date=${todayStr}`);
      if (res.data?.success) {
        setAppointments(res.data.data.appointments || []);
      }
    } catch {
      // Fallback: fetch without date filter
      try {
        const fallbackRes = await apiClient.get("/appointments?limit=50");
        if (fallbackRes.data?.success) {
          setAppointments(fallbackRes.data.data.appointments || []);
        }
      } catch (err) {
        console.error("Failed to load appointments", err);
      }
    } finally {
      setIsLoadingAppointments(false);
    }
  }, []);

  // Fetch departments and doctors
  const fetchCatalogue = useCallback(async () => {
    try {
      const [deptRes, docRes] = await Promise.all([
        apiClient.get("/departments"),
        apiClient.get("/doctors?limit=50"),
      ]);
      if (deptRes.data?.success) setDepartments(deptRes.data.data.departments || []);
      if (docRes.data?.success) {
        const docs = docRes.data.data.doctors || [];
        setDoctors(docs);
        if (docs.length > 0 && !selectedDoctorId) {
          setSelectedDoctorId(docs[0]._id);
        }
      }
    } catch (err) {
      console.error("Failed to load catalogue", err);
    }
  }, [selectedDoctorId]);

  useEffect(() => {
    void fetchAppointments();
    void fetchCatalogue();
  }, [fetchAppointments, fetchCatalogue]);

  // Socket updates
  useEffect(() => {
    if (!socket) return;
    const handleUpdate = () => void fetchAppointments();
    socket.on("queue.checked_in", handleUpdate);
    socket.on("queue.called", handleUpdate);
    return () => {
      socket.off("queue.checked_in", handleUpdate);
      socket.off("queue.called", handleUpdate);
    };
  }, [socket, fetchAppointments]);

  // One-click check-in
  const handleCheckIn = async (appointment: AppointmentRow) => {
    try {
      const res = await apiClient.post("/queue/check-in", {
        appointmentId: appointment._id,
      });
      if (res.data?.success) {
        const ticket = res.data.data;
        const patientName = appointment.patientId?.userId?.fullName || "Patient";
        setCheckedInToken({ tokenNumber: ticket.tokenNumber, patientName });
        await fetchAppointments();
      }
    } catch {
      alert("Failed to check in patient. Ensure appointment is in BOOKED status.");
    }
  };

  // Submit Walk-in Booking
  const handleWalkinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctorId || !walkinPatient.fullName || !walkinPatient.phone) {
      alert("Please fill in patient name, phone number, and select a doctor.");
      return;
    }

    setIsSubmittingWalkin(true);
    setWalkinSuccessData(null);
    try {
      // Create slot in next 10 minutes
      const now = new Date();
      const startAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

      const res = await apiClient.post("/appointments/walkin", {
        doctorId: selectedDoctorId,
        startAt,
        patientData: {
          fullName: walkinPatient.fullName,
          phone: walkinPatient.phone,
          email: walkinPatient.email || `walkin.${Date.now()}@medicare360.local`,
          gender: walkinPatient.gender,
          bloodGroup: walkinPatient.bloodGroup,
        },
        paymentMethod,
      });

      if (res.data?.success) {
        const appointmentId = res.data.data.appointment._id;
        const invoiceNumber = res.data.data.invoice?.invoiceNumber || "INV-COUNTER";

        // Auto check in to issue atomic token immediately
        let tokenNumber: number | undefined = undefined;
        try {
          const checkinRes = await apiClient.post("/queue/check-in", { appointmentId });
          if (checkinRes.data?.success) {
            tokenNumber = checkinRes.data.data.tokenNumber;
          }
        } catch {
          // Check-in deferred or failed
        }

        setWalkinSuccessData({
          appointmentId,
          tokenNumber,
          invoiceNumber,
        });

        // Reset form
        setWalkinPatient({
          fullName: "",
          phone: "",
          email: "",
          gender: "MALE",
          bloodGroup: "O+",
          reason: "General Consultation",
        });

        await fetchAppointments();
      }
    } catch {
      alert("Failed to create walk-in booking. Please check slot availability.");
    } finally {
      setIsSubmittingWalkin(false);
    }
  };

  // Selected doctor details
  const currentDoc = doctors.find((d) => d._id === selectedDoctorId);
  const consultationFee = currentDoc?.consultationFee || 800;
  const gstAmount = Math.round(consultationFee * 0.18);
  const totalPayable = consultationFee + gstAmount;

  // Filter appointments
  const filteredAppointments = appointments.filter((a) => {
    const name = a.patientId?.userId?.fullName || "";
    const phone = a.patientId?.userId?.phone || "";
    const doc = a.doctorId?.userId?.fullName || "";
    const q = searchQuery.toLowerCase();
    return name.toLowerCase().includes(q) || phone.includes(q) || doc.toLowerCase().includes(q);
  });

  return (
    <div style={{ background: "var(--bg-main)", minHeight: "100vh", padding: "2rem 0" }}>
      <div className="container">
        {/* Header Strip */}
        <div
          className="card"
          style={{
            padding: "1.75rem 2rem",
            marginBottom: "1.75rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1.25rem",
            background: "linear-gradient(135deg, var(--bg-card) 0%, rgba(5, 150, 105, 0.05) 100%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                boxShadow: "0 4px 12px rgba(5, 150, 105, 0.25)",
              }}
            >
              <Users size={28} />
            </div>
            <div>
              <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>Reception OPD Desk</h1>
              <p
                style={{
                  margin: "0.25rem 0 0 0",
                  color: "var(--text-secondary)",
                  fontSize: "0.875rem",
                }}
              >
                Patient Check-In, Counter Walk-in Registration, Cash Billing & Lobby Queue
                Management
              </p>
            </div>
          </div>

          {/* Navigation & Display Screen Link */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div
              style={{
                display: "flex",
                background: "var(--bg-surface-subtle)",
                padding: "0.3rem",
                borderRadius: "12px",
                gap: "0.35rem",
              }}
            >
              <button
                onClick={() => setActiveTab("CHECKIN")}
                className={`btn ${activeTab === "CHECKIN" ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
              >
                <Clock size={16} />
                <span>Check-In Desk</span>
              </button>
              <button
                onClick={() => setActiveTab("WALKIN")}
                className={`btn ${activeTab === "WALKIN" ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
              >
                <UserPlus size={16} />
                <span>Walk-In Registration</span>
              </button>
              <button
                onClick={() => setActiveTab("ROSTER")}
                className={`btn ${activeTab === "ROSTER" ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
              >
                <Stethoscope size={16} />
                <span>Doctor Roster</span>
              </button>
            </div>

            <Link
              to="/display/general-medicine"
              target="_blank"
              className="btn btn-secondary"
              style={{
                padding: "0.5rem 0.85rem",
                fontSize: "0.875rem",
                display: "flex",
                alignItems: "center",
                gap: "0.35rem",
              }}
              title="Launch Big-Screen Waiting Lobby Display"
            >
              <Tv size={16} />
              <span>Lobby Display</span>
            </Link>
          </div>
        </div>

        {/* --------------------------------------------------------------- */}
        {/* TAB 1: CHECK-IN DESK */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "CHECKIN" && (
          <div>
            {/* Checked-In Token Banner Alert */}
            {checkedInToken && (
              <div
                style={{
                  background:
                    "linear-gradient(135deg, rgba(5, 150, 105, 0.15) 0%, rgba(5, 150, 105, 0.05) 100%)",
                  border: "1px solid var(--primary-600)",
                  padding: "1.25rem 1.5rem",
                  borderRadius: "14px",
                  marginBottom: "1.5rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "1rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  <div
                    style={{
                      background: "var(--primary-600)",
                      color: "#ffffff",
                      fontSize: "1.75rem",
                      fontWeight: 800,
                      padding: "0.5rem 1rem",
                      borderRadius: "10px",
                    }}
                  >
                    #{checkedInToken.tokenNumber}
                  </div>
                  <div>
                    <h3
                      style={{
                        fontSize: "1.125rem",
                        fontWeight: 800,
                        margin: 0,
                        color: "var(--primary-700)",
                      }}
                    >
                      Token Issued Successfully!
                    </h3>
                    <p
                      style={{
                        margin: "0.2rem 0 0 0",
                        color: "var(--text-main)",
                        fontSize: "0.875rem",
                      }}
                    >
                      Patient <strong>{checkedInToken.patientName}</strong> is now checked in and
                      active on the doctor's queue.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setCheckedInToken(null)}
                  className="btn btn-outline"
                  style={{ padding: "0.4rem 0.75rem", fontSize: "0.8125rem" }}
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Appointment Search & Table */}
            <div className="card" style={{ padding: "1.5rem" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.25rem",
                  flexWrap: "wrap",
                  gap: "1rem",
                }}
              >
                <div>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0 }}>
                    Today's Scheduled Appointments
                  </h2>
                  <p
                    style={{
                      margin: "0.25rem 0 0 0",
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    Locate patient bookings and check them in to generate live OPD tokens
                    atomically.
                  </p>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    minWidth: "300px",
                  }}
                >
                  <Search size={18} style={{ color: "var(--text-muted)" }} />
                  <input
                    type="text"
                    placeholder="Search by patient name, phone, doctor..."
                    className="input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              {isLoadingAppointments ? (
                <div style={{ padding: "3rem", textAlign: "center" }}>
                  <div className="skeleton" style={{ height: "180px", borderRadius: "12px" }} />
                </div>
              ) : filteredAppointments.length === 0 ? (
                <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <Calendar size={40} style={{ margin: "0 auto 0.75rem auto", opacity: 0.5 }} />
                  <p style={{ fontWeight: 600, fontSize: "1rem" }}>
                    No matching appointments found.
                  </p>
                  <p style={{ fontSize: "0.875rem" }}>
                    Use the Walk-In tab to register patients arriving directly at the hospital.
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9375rem" }}
                  >
                    <thead>
                      <tr
                        style={{
                          borderBottom: "1px solid var(--border-color)",
                          textAlign: "left",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <th style={{ padding: "0.75rem 1rem" }}>Time Slot</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Patient</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Doctor</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Source</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Status</th>
                        <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAppointments.map((appt) => {
                        const canCheckIn = appt.status === "BOOKED";
                        const isCheckedIn =
                          appt.status === "CHECKED_IN" || appt.status === "IN_CONSULT";
                        const timeStr = new Date(appt.startAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        });

                        return (
                          <tr
                            key={appt._id}
                            style={{ borderBottom: "1px solid var(--border-color)" }}
                          >
                            <td style={{ padding: "1rem", fontWeight: 700 }}>{timeStr}</td>
                            <td style={{ padding: "1rem" }}>
                              <span style={{ fontWeight: 700 }}>
                                {appt.patientId?.userId?.fullName || "Patient"}
                              </span>
                              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                                {appt.patientId?.userId?.phone || "No contact"}
                              </div>
                            </td>
                            <td style={{ padding: "1rem" }}>
                              <span style={{ fontWeight: 600 }}>
                                Dr. {appt.doctorId?.userId?.fullName || "Physician"}
                              </span>
                              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                                {appt.doctorId?.specialization || "OPD"}
                              </div>
                            </td>
                            <td style={{ padding: "1rem" }}>
                              <span
                                style={{
                                  fontSize: "0.75rem",
                                  padding: "0.2rem 0.5rem",
                                  borderRadius: "6px",
                                  background:
                                    appt.source === "WALKIN"
                                      ? "rgba(245, 158, 11, 0.1)"
                                      : "rgba(5, 150, 105, 0.1)",
                                  color:
                                    appt.source === "WALKIN" ? "#b45309" : "var(--primary-700)",
                                  fontWeight: 600,
                                }}
                              >
                                {appt.source || "ONLINE"}
                              </span>
                            </td>
                            <td style={{ padding: "1rem" }}>
                              <span
                                className={`badge badge-${
                                  appt.status === "BOOKED"
                                    ? "primary"
                                    : isCheckedIn
                                      ? "success"
                                      : appt.status === "COMPLETED"
                                        ? "neutral"
                                        : "danger"
                                }`}
                              >
                                {appt.status}
                              </span>
                            </td>
                            <td style={{ padding: "1rem", textAlign: "right" }}>
                              {canCheckIn ? (
                                <button
                                  onClick={() => handleCheckIn(appt)}
                                  className="btn btn-primary"
                                  style={{
                                    padding: "0.4rem 0.85rem",
                                    fontSize: "0.8125rem",
                                    fontWeight: 700,
                                  }}
                                >
                                  <CheckCircle size={14} />
                                  <span>Check In</span>
                                </button>
                              ) : isCheckedIn ? (
                                <span
                                  style={{
                                    fontSize: "0.8125rem",
                                    color: "#10b981",
                                    fontWeight: 700,
                                  }}
                                >
                                  ✓ In Queue
                                </span>
                              ) : (
                                <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                                  {appt.status}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* TAB 2: WALKIN REGISTRATION & CASH INVOICE */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "WALKIN" && (
          <div>
            {walkinSuccessData && (
              <div
                style={{
                  background:
                    "linear-gradient(135deg, rgba(5, 150, 105, 0.12) 0%, rgba(5, 150, 105, 0.04) 100%)",
                  border: "1px solid var(--primary-600)",
                  padding: "1.5rem",
                  borderRadius: "14px",
                  marginBottom: "1.75rem",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    color: "#10b981",
                    fontWeight: 800,
                    fontSize: "1.125rem",
                  }}
                >
                  <ShieldCheck size={26} />
                  <span>Walk-in Patient Booked & Invoiced Successfully!</span>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "1rem",
                    marginTop: "1rem",
                  }}
                >
                  <div
                    style={{
                      background: "var(--bg-card)",
                      padding: "0.875rem",
                      borderRadius: "10px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--text-secondary)",
                        fontWeight: 600,
                      }}
                    >
                      LIVE TOKEN ISSUED
                    </span>
                    <h3
                      style={{
                        fontSize: "1.75rem",
                        fontWeight: 800,
                        color: "var(--primary-600)",
                        margin: "0.25rem 0 0 0",
                      }}
                    >
                      {walkinSuccessData.tokenNumber
                        ? `#${walkinSuccessData.tokenNumber}`
                        : "Pending Check-in"}
                    </h3>
                  </div>
                  <div
                    style={{
                      background: "var(--bg-card)",
                      padding: "0.875rem",
                      borderRadius: "10px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--text-secondary)",
                        fontWeight: 600,
                      }}
                    >
                      INVOICE NUMBER
                    </span>
                    <h3 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0.25rem 0 0 0" }}>
                      {walkinSuccessData.invoiceNumber}
                    </h3>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.25rem" }}>
                  <button
                    onClick={() =>
                      alert(`Printing Official Tax Receipt: ${walkinSuccessData.invoiceNumber}`)
                    }
                    className="btn btn-primary"
                    style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
                  >
                    <Download size={16} />
                    <span>Print Invoice Receipt</span>
                  </button>
                  <button
                    onClick={() => setWalkinSuccessData(null)}
                    className="btn btn-secondary"
                    style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
                  >
                    Register Next Walk-in
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleWalkinSubmit}>
              <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: "1.75rem" }}>
                {/* Patient Information Form Card */}
                <div className="card" style={{ padding: "1.75rem" }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, marginBottom: "0.35rem" }}>
                    Patient Demographics
                  </h2>
                  <p
                    style={{
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                      marginBottom: "1.25rem",
                    }}
                  >
                    Quick entry for unregistered or walk-in patients arriving at the clinic.
                  </p>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "1rem",
                      marginBottom: "1rem",
                    }}
                  >
                    <div>
                      <label
                        style={{
                          fontSize: "0.8125rem",
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                        }}
                      >
                        Patient Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Ramesh Kumar"
                        className="input"
                        value={walkinPatient.fullName}
                        onChange={(e) =>
                          setWalkinPatient({ ...walkinPatient, fullName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label
                        style={{
                          fontSize: "0.8125rem",
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                        }}
                      >
                        Mobile Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="10-digit mobile number"
                        className="input"
                        value={walkinPatient.phone}
                        onChange={(e) =>
                          setWalkinPatient({ ...walkinPatient, phone: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      gap: "1rem",
                      marginBottom: "1rem",
                    }}
                  >
                    <div>
                      <label
                        style={{
                          fontSize: "0.8125rem",
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                        }}
                      >
                        Gender
                      </label>
                      <select
                        className="input"
                        value={walkinPatient.gender}
                        onChange={(e) =>
                          setWalkinPatient({ ...walkinPatient, gender: e.target.value })
                        }
                      >
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                    <div>
                      <label
                        style={{
                          fontSize: "0.8125rem",
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                        }}
                      >
                        Blood Group
                      </label>
                      <select
                        className="input"
                        value={walkinPatient.bloodGroup}
                        onChange={(e) =>
                          setWalkinPatient({ ...walkinPatient, bloodGroup: e.target.value })
                        }
                      >
                        <option value="O+">O+</option>
                        <option value="A+">A+</option>
                        <option value="B+">B+</option>
                        <option value="AB+">AB+</option>
                        <option value="O-">O-</option>
                        <option value="A-">A-</option>
                        <option value="B-">B-</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>
                    <div>
                      <label
                        style={{
                          fontSize: "0.8125rem",
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                        }}
                      >
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="patient@example.com"
                        className="input"
                        value={walkinPatient.email}
                        onChange={(e) =>
                          setWalkinPatient({ ...walkinPatient, email: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-secondary)",
                      }}
                    >
                      Reason for Visit / Symptoms
                    </label>
                    <textarea
                      rows={2}
                      className="input"
                      value={walkinPatient.reason}
                      onChange={(e) =>
                        setWalkinPatient({ ...walkinPatient, reason: e.target.value })
                      }
                    />
                  </div>
                </div>

                {/* Doctor Selection & Counter Payment Card */}
                <div className="card" style={{ padding: "1.75rem" }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, marginBottom: "0.35rem" }}>
                    Physician & Counter Payment
                  </h2>
                  <p
                    style={{
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                      marginBottom: "1.25rem",
                    }}
                  >
                    Select attending specialist and collect counter payment.
                  </p>

                  <div style={{ marginBottom: "1rem" }}>
                    <label
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-secondary)",
                      }}
                    >
                      Select Department
                    </label>
                    <select
                      className="input"
                      value={selectedDeptId}
                      onChange={(e) => setSelectedDeptId(e.target.value)}
                    >
                      <option value="">All Departments</option>
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ marginBottom: "1.25rem" }}>
                    <label
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-secondary)",
                      }}
                    >
                      Select Attending Doctor *
                    </label>
                    <select
                      required
                      className="input"
                      value={selectedDoctorId}
                      onChange={(e) => setSelectedDoctorId(e.target.value)}
                    >
                      {doctors.map((doc) => (
                        <option key={doc._id} value={doc._id}>
                          Dr. {doc.userId?.fullName || "Physician"} ({doc.specialization}) - ₹
                          {doc.consultationFee}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Payment Method Selector */}
                  <div style={{ marginBottom: "1.25rem" }}>
                    <label
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-secondary)",
                        display: "block",
                        marginBottom: "0.5rem",
                      }}
                    >
                      Counter Payment Mode
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("CASH")}
                        className={`btn ${paymentMethod === "CASH" ? "btn-primary" : "btn-secondary"}`}
                        style={{ padding: "0.5rem", fontSize: "0.875rem" }}
                      >
                        <DollarSign size={16} />
                        <span>Cash Collection</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("CARD")}
                        className={`btn ${paymentMethod === "CARD" ? "btn-primary" : "btn-secondary"}`}
                        style={{ padding: "0.5rem", fontSize: "0.875rem" }}
                      >
                        <CreditCard size={16} />
                        <span>Counter POS Card</span>
                      </button>
                    </div>
                  </div>

                  {/* Billing Calculation Box */}
                  <div
                    style={{
                      background: "var(--bg-surface-subtle)",
                      padding: "1rem",
                      borderRadius: "10px",
                      marginBottom: "1.5rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.875rem",
                        marginBottom: "0.35rem",
                      }}
                    >
                      <span>Consultation Fee:</span>
                      <strong>₹{consultationFee}</strong>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.875rem",
                        marginBottom: "0.5rem",
                      }}
                    >
                      <span>GST (18%):</span>
                      <strong>₹{gstAmount}</strong>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "1.125rem",
                        fontWeight: 800,
                        borderTop: "1px solid var(--border-color)",
                        paddingTop: "0.5rem",
                        color: "var(--primary-700)",
                      }}
                    >
                      <span>Total Payable:</span>
                      <span>₹{totalPayable}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingWalkin}
                    className="btn btn-primary"
                    style={{ width: "100%", padding: "0.75rem", fontWeight: 700 }}
                  >
                    <span>
                      {isSubmittingWalkin
                        ? "Registering & Generating Token..."
                        : "Confirm Booking & Issue Token"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* TAB 3: DOCTOR ROSTER */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "ROSTER" && (
          <div className="card" style={{ padding: "1.75rem" }}>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0 }}>
              Hospital OPD Doctor Directory & Roster
            </h2>
            <p
              style={{
                margin: "0.25rem 0 1.25rem 0",
                color: "var(--text-secondary)",
                fontSize: "0.875rem",
              }}
            >
              Active specialists and current consultation room assignments.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "1.25rem",
              }}
            >
              {doctors.map((doc, idx) => (
                <div
                  key={doc._id}
                  style={{
                    border: "1px solid var(--border-color)",
                    borderRadius: "12px",
                    padding: "1.25rem",
                    background: "var(--bg-surface-subtle)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                    }}
                  >
                    <div>
                      <h3 style={{ fontSize: "1.0625rem", fontWeight: 800, margin: 0 }}>
                        Dr. {doc.userId?.fullName || `Specialist ${idx + 1}`}
                      </h3>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          color: "var(--primary-600)",
                          display: "inline-block",
                          marginTop: "0.2rem",
                        }}
                      >
                        {doc.specialization}
                      </span>
                    </div>
                    <span
                      style={{
                        background: "rgba(16, 185, 129, 0.15)",
                        color: "#10b981",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        padding: "0.2rem 0.5rem",
                        borderRadius: "10px",
                      }}
                    >
                      On Duty
                    </span>
                  </div>

                  <div
                    style={{
                      marginTop: "1rem",
                      fontSize: "0.8125rem",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <div>
                      Room: <strong>OPD Room #{301 + (idx % 6)}</strong>
                    </div>
                    <div>
                      Consultation Fee: <strong>₹{doc.consultationFee}</strong>
                    </div>
                    <div>
                      Slot Duration: <strong>{doc.slotDurationMin} mins</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

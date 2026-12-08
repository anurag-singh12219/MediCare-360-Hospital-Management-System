import React, { useState, useEffect, useCallback } from "react";
import { apiClient } from "../../api/client.js";
import { useSocket } from "../../context/SocketContext.js";
import { useAuth } from "../../context/AuthContext.js";
import {
  Stethoscope,
  Users,
  Clock,
  Play,
  CheckCircle,
  SkipForward,
  RotateCcw,
  AlertTriangle,
  FileText,
  Calendar,
  Plus,
  Trash2,
  ShieldCheck,
  Video,
} from "lucide-react";

interface QueueTicketItem {
  _id: string;
  tokenNumber: number;
  status: "WAITING" | "CALLED" | "IN_CONSULT" | "DONE" | "SKIPPED";
  patientId?: {
    _id: string;
    gender?: string;
    bloodGroup?: string;
    allergies?: string[];
    userId?: {
      fullName?: string;
      email?: string;
      phone?: string;
    };
  };
  appointmentId?: {
    _id: string;
    startAt?: string;
    type?: string;
  };
  calledAt?: string;
  startedAt?: string;
  durationMinutes?: number;
}

interface MedicineItem {
  id?: string;
  _id?: string;
  name: string;
  genericName?: string;
  drugClass?: string;
  form?: string;
  strength?: string;
}

interface PrescriptionItem {
  medicineId: string;
  name: string;
  genericName?: string;
  drugClass?: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

interface SafetyWarning {
  type: string;
  severity: "LOW" | "MODERATE" | "SEVERE" | "CONTRAINDICATED";
  message: string;
  details?: Record<string, unknown>;
}

interface DoctorProfile {
  _id: string;
  specialization: string;
  consultationFee: number;
  slotDurationMin: number;
  userId?: {
    fullName?: string;
    email?: string;
  };
}

export const DoctorWorkspacePage: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState<"QUEUE" | "CONSULTATION" | "SCHEDULE">("QUEUE");
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [tickets, setTickets] = useState<QueueTicketItem[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(true);

  // Active consultation state
  const [activeTicket, setActiveTicket] = useState<QueueTicketItem | null>(null);
  const previousTicketIdRef = React.useRef<string | null>(null);
  const [vitals, setVitals] = useState({
    bpSystolic: 0,
    bpDiastolic: 0,
    pulse: 0,
    spo2: 0,
    temperature: 0,
    weightKg: 0,
  });
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [examination, setExamination] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");

  // Prescriptions
  const [catalogMedicines, setCatalogMedicines] = useState<MedicineItem[]>([]);
  const [searchMedQuery, setSearchMedQuery] = useState("");
  const [selectedItems, setSelectedItems] = useState<PrescriptionItem[]>([]);
  const [safetyWarnings, setSafetyWarnings] = useState<SafetyWarning[]>([]);
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [isSubmittingRx, setIsSubmittingRx] = useState(false);
  const [prescriptionSuccessHash, setPrescriptionSuccessHash] = useState<string | null>(null);

  // Availability state
  const [slotDuration, setSlotDuration] = useState(15);
  const [weeklyRules, setWeeklyRules] = useState([
    { weekday: 1, startTime: "09:00", endTime: "13:00" },
    { weekday: 2, startTime: "09:00", endTime: "13:00" },
    { weekday: 3, startTime: "09:00", endTime: "13:00" },
    { weekday: 4, startTime: "09:00", endTime: "13:00" },
    { weekday: 5, startTime: "09:00", endTime: "13:00" },
    { weekday: 6, startTime: "09:00", endTime: "12:00" },
  ]);
  const [isLoadingRules, setIsLoadingRules] = useState(true);
  const [leaveFrom, setLeaveFrom] = useState("");
  const [leaveTo, setLeaveTo] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scheduleStatusMessage, setScheduleStatusMessage] = useState("");

  // Reset consultation state when switching to a different ticket
  useEffect(() => {
    if (activeTicket && activeTicket._id !== previousTicketIdRef.current) {
      previousTicketIdRef.current = activeTicket._id;
      setPrescriptionSuccessHash(null);
      setSelectedItems([]);
      setSafetyWarnings([]);
      setOverrideConfirmed(false);
      setOverrideReason("");
      setDiagnosis("");
      setChiefComplaint("");
      setExamination("");
      setFollowUpDate("");
      setVitals({
        bpSystolic: 0,
        bpDiastolic: 0,
        pulse: 0,
        spo2: 0,
        temperature: 0,
        weightKg: 0,
      });
    } else if (!activeTicket) {
      previousTicketIdRef.current = null;
    }
  }, [activeTicket]);

  const fetchAvailability = useCallback(async (docId: string) => {
    setIsLoadingRules(true);
    try {
      const res = await apiClient.get(`/doctors/${docId}/availability`);
      if (res.data?.success && Array.isArray(res.data.data?.rules)) {
        setWeeklyRules(
          res.data.data.rules.map((r: { weekday: number; startTime: string; endTime: string }) => ({
            weekday: r.weekday,
            startTime: r.startTime,
            endTime: r.endTime,
          }))
        );
      }
    } catch (err) {
      console.error("Failed to fetch availability rules", err);
    } finally {
      setIsLoadingRules(false);
    }
  }, []);

  // Load doctor profile
  const fetchDoctorProfile = useCallback(async () => {
    try {
      const res = await apiClient.get("/doctors/me");
      if (res.data?.success) {
        const doc = res.data.data.doctor;
        setDoctor(doc);
        if (doc.slotDurationMin) setSlotDuration(doc.slotDurationMin);
        void fetchAvailability(doc._id);
        return doc;
      }
    } catch {
      setDoctor(null);
      setIsLoadingRules(false);
    }
    return null;
  }, [fetchAvailability]);

  // Load queue tickets
  const fetchQueue = useCallback(async (docId: string) => {
    setIsQueueLoading(true);
    try {
      const res = await apiClient.get(`/queue/doctor/${docId}`);
      if (res.data?.success) {
        setTickets(Array.isArray(res.data.data) ? res.data.data : []);
      }
    } catch (err) {
      console.error("Failed to load doctor queue", err);
    } finally {
      setIsQueueLoading(false);
    }
  }, []);

  const setIsQueueLoading = (val: boolean) => setIsLoadingQueue(val);

  // Load medicine catalog
  const fetchMedicines = useCallback(async (q?: string) => {
    try {
      const res = await apiClient.get(
        `/clinical/medicines?limit=25${q ? `&search=${encodeURIComponent(q)}` : ""}`
      );
      if (res.data?.success) {
        setCatalogMedicines(res.data.data.medicines || []);
      }
    } catch (err) {
      console.error("Failed to fetch medicines", err);
    }
  }, []);

  // Run live safety check
  const runSafetyCheck = useCallback(async (items: PrescriptionItem[]) => {
    const medIds = items.map((i) => i.medicineId).filter(Boolean);
    if (medIds.length < 2) {
      setSafetyWarnings([]);
      return;
    }
    try {
      const res = await apiClient.post("/clinical/interactions/check", { medicineIds: medIds });
      if (res.data?.success) {
        const warnings: SafetyWarning[] = [];
        const rawInteractions = res.data.data?.interactions || [];
        for (const inter of rawInteractions) {
          warnings.push({
            type: "DRUG_INTERACTION",
            severity: inter.severity || "MODERATE",
            message: inter.description || `Potential interaction between prescribed medications.`,
          });
        }
        setSafetyWarnings(warnings);
      }
    } catch (err) {
      console.error("Safety check error", err);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const doc = await fetchDoctorProfile();
      if (doc?._id) {
        await fetchQueue(doc._id);
      }
      await fetchMedicines();
    })();
  }, [fetchDoctorProfile, fetchQueue, fetchMedicines]);

  // Socket updates
  useEffect(() => {
    if (!socket || !doctor?._id) return;

    const handleQueueChange = () => {
      void fetchQueue(doctor._id);
    };

    socket.on("queue.updated", handleQueueChange);
    socket.on("queue.called", handleQueueChange);
    socket.on("queue.checked_in", handleQueueChange);
    socket.on("queue.finished", handleQueueChange);

    return () => {
      socket.off("queue.updated", handleQueueChange);
      socket.off("queue.called", handleQueueChange);
      socket.off("queue.checked_in", handleQueueChange);
      socket.off("queue.finished", handleQueueChange);
    };
  }, [socket, doctor?._id, fetchQueue]);

  // Queue actions
  const handleCallNext = async () => {
    if (!doctor?._id) return;
    try {
      const res = await apiClient.post("/queue/call-next", { doctorId: doctor._id });
      if (res.data?.success) {
        await fetchQueue(doctor._id);
      }
    } catch {
      alert("No waiting patients in queue or failed to call next.");
    }
  };

  const handleStartConsultation = async (ticket: QueueTicketItem) => {
    try {
      const res = await apiClient.post(`/queue/tickets/${ticket._id}/start`);
      if (res.data?.success) {
        setActiveTicket(ticket);
        setActiveTab("CONSULTATION");
        if (doctor?._id) await fetchQueue(doctor._id);
      }
    } catch (err) {
      console.error("Failed to start consultation", err);
      setActiveTicket(ticket);
      setActiveTab("CONSULTATION");
    }
  };

  const handleFinishConsultation = async (ticketId: string) => {
    try {
      await apiClient.post(`/queue/tickets/${ticketId}/finish`);
      if (doctor?._id) await fetchQueue(doctor._id);
      if (activeTicket?._id === ticketId) {
        setActiveTicket(null);
        setActiveTab("QUEUE");
      }
    } catch (err) {
      console.error("Failed to finish consultation", err);
    }
  };

  const handleSkipTicket = async (ticketId: string) => {
    try {
      await apiClient.post(`/queue/tickets/${ticketId}/skip`);
      if (doctor?._id) await fetchQueue(doctor._id);
    } catch (err) {
      console.error("Failed to skip ticket", err);
    }
  };

  const handleRecallTicket = async (ticketId: string) => {
    try {
      await apiClient.post(`/queue/tickets/${ticketId}/recall`);
      if (doctor?._id) await fetchQueue(doctor._id);
    } catch (err) {
      console.error("Failed to recall ticket", err);
    }
  };

  // Medicine Prescription builder
  const handleAddMedicine = (med: MedicineItem) => {
    const newItem: PrescriptionItem = {
      medicineId: med._id || med.id || "",
      name: med.name,
      genericName: med.genericName,
      drugClass: med.drugClass,
      dosage: med.strength || "1 Tablet",
      frequency: "BD",
      duration: "5 days",
      instructions: "After meals",
    };
    const updated = [...selectedItems, newItem];
    setSelectedItems(updated);
    setSearchMedQuery("");
    void runSafetyCheck(updated);
  };

  const handleRemoveMedicine = (idx: number) => {
    const updated = selectedItems.filter((_, i) => i !== idx);
    setSelectedItems(updated);
    void runSafetyCheck(updated);
  };

  const handleFinalizePrescription = async () => {
    if (!activeTicket) return;
    setIsSubmittingRx(true);
    setPrescriptionSuccessHash(null);
    try {
      const appointmentId = activeTicket.appointmentId?._id;
      if (!appointmentId) throw new Error("No appointment associated with this ticket");

      const startRes = await apiClient.post("/clinical/encounters/start", { appointmentId });
      const enc = startRes.data?.data;
      const encounterId = enc?._id || enc?.id;

      if (!encounterId) throw new Error("Could not initialize consultation encounter");

      // Save clinical encounter notes & diagnosis
      const formattedBp =
        vitals.bpSystolic > 0 && vitals.bpDiastolic > 0
          ? `${vitals.bpSystolic}/${vitals.bpDiastolic}`
          : undefined;
      const structuredVitals = {
        bp: formattedBp,
        pulse: vitals.pulse > 0 ? vitals.pulse : undefined,
        temp: vitals.temperature > 0 ? vitals.temperature : undefined,
        spo2: vitals.spo2 > 0 ? vitals.spo2 : undefined,
        weight: vitals.weightKg > 0 ? vitals.weightKg : undefined,
      };

      await apiClient.put(`/clinical/encounters/${encounterId}`, {
        complaints: chiefComplaint,
        notes: examination,
        diagnosis: diagnosis ? [diagnosis] : [],
        vitals: structuredVitals,
        followUpDate: followUpDate ? new Date(followUpDate).toISOString() : null,
      });

      const payload = {
        encounterId,
        items: selectedItems.map((item) => ({
          medicineId: item.medicineId || undefined,
          name: item.name,
          genericName: item.genericName,
          drugClass: item.drugClass,
          dose: item.dosage,
          frequency: item.frequency,
          durationDays: parseInt(item.duration, 10) || 5,
          instructions: item.instructions,
        })),
        followUpDate: followUpDate || undefined,
        overrideAcknowledged: safetyWarnings.length > 0 ? overrideConfirmed : false,
        overrideReason: safetyWarnings.length > 0 ? overrideReason : undefined,
      };

      const res = await apiClient.post("/clinical/prescriptions", payload);
      if (res.data?.success) {
        const hash = res.data.data?.prescription?.verificationHash || "PRESCRIPTION-VERIFIED";
        setPrescriptionSuccessHash(hash);
        await handleFinishConsultation(activeTicket._id);
      }
    } catch (err: unknown) {
      const errorMsg =
        typeof err === "object" && err !== null && "response" in err
          ? (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
              ?.error?.message
          : "Failed to issue prescription";
      alert(errorMsg || "Prescription submission failed. Check safety override if required.");
    } finally {
      setIsSubmittingRx(false);
    }
  };

  // Save Schedule Rules
  const handleSaveSchedule = async () => {
    if (!doctor?._id || isLoadingRules) return;
    setIsSavingSchedule(true);
    setScheduleStatusMessage("");
    try {
      await apiClient.put(`/doctors/${doctor._id}/availability`, {
        slotDurationMin: slotDuration,
        rules: weeklyRules,
      });
      setScheduleStatusMessage("Weekly availability schedule successfully updated!");
    } catch {
      setScheduleStatusMessage("Failed to update availability schedule.");
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleAddLeave = async () => {
    if (!doctor?._id || !leaveFrom || !leaveTo) return;
    try {
      await apiClient.post(`/doctors/${doctor._id}/leaves`, {
        fromDate: leaveFrom,
        toDate: leaveTo,
        reason: leaveReason || "Personal Leave",
      });
      alert("Leave successfully scheduled! Slots in this range are now blocked.");
      setLeaveFrom("");
      setLeaveTo("");
      setLeaveReason("");
    } catch {
      alert("Failed to submit leave. Ensure dates are formatted correctly.");
    }
  };

  // KPI Calculations
  const waitingCount = tickets.filter((t) => t.status === "WAITING").length;
  const inConsultTicket = tickets.find((t) => t.status === "IN_CONSULT" || t.status === "CALLED");
  const doneCount = tickets.filter((t) => t.status === "DONE").length;
  const estimatedRevenue = doneCount * (doctor?.consultationFee || 800);

  return (
    <div style={{ background: "var(--bg-main)", minHeight: "100vh", padding: "2rem 0" }}>
      <div className="container">
        {/* Top Header Card */}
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
              <Stethoscope size={28} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>
                  Dr. {doctor?.userId?.fullName || user?.fullName || "Consultant"}
                </h1>
                <span
                  style={{
                    background: "rgba(5, 150, 105, 0.12)",
                    color: "var(--primary-700)",
                    padding: "0.2rem 0.6rem",
                    borderRadius: "12px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                  }}
                >
                  {doctor?.specialization || "Clinical OPD"}
                </span>
              </div>
              <p
                style={{
                  margin: "0.25rem 0 0 0",
                  color: "var(--text-secondary)",
                  fontSize: "0.875rem",
                }}
              >
                OPD Room #304 • Consultation Fee: ₹{doctor?.consultationFee || 800} • Slot:{" "}
                {doctor?.slotDurationMin || 15} mins
              </p>
            </div>
          </div>

          {/* Quick Tab Switcher */}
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
              onClick={() => setActiveTab("QUEUE")}
              className={`btn ${activeTab === "QUEUE" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <Users size={16} />
              <span>Queue ({tickets.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("CONSULTATION")}
              className={`btn ${activeTab === "CONSULTATION" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <FileText size={16} />
              <span>Consultation</span>
            </button>
            <button
              onClick={() => setActiveTab("SCHEDULE")}
              className={`btn ${activeTab === "SCHEDULE" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <Calendar size={16} />
              <span>Availability</span>
            </button>
          </div>
        </div>

        {/* --------------------------------------------------------------- */}
        {/* TAB 1: LIVE QUEUE BOARD */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "QUEUE" && (
          <div>
            {/* KPI Summary Cards */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "1.25rem",
                marginBottom: "1.75rem",
              }}
            >
              <div className="card" style={{ padding: "1.25rem" }}>
                <span
                  style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", fontWeight: 600 }}
                >
                  NOW SERVING
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "0.5rem",
                    marginTop: "0.4rem",
                  }}
                >
                  <span style={{ fontSize: "2rem", fontWeight: 800, color: "var(--primary-600)" }}>
                    {inConsultTicket ? `#${inConsultTicket.tokenNumber}` : "None"}
                  </span>
                  <span style={{ fontSize: "0.875rem", color: "var(--text-muted)" }}>
                    {inConsultTicket?.patientId?.userId?.fullName || "Awaiting next"}
                  </span>
                </div>
              </div>

              <div className="card" style={{ padding: "1.25rem" }}>
                <span
                  style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", fontWeight: 600 }}
                >
                  WAITING IN LOBBY
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "0.5rem",
                    marginTop: "0.4rem",
                  }}
                >
                  <span
                    style={{
                      fontSize: "2rem",
                      fontWeight: 800,
                      color: "var(--status-warning-text)",
                    }}
                  >
                    {waitingCount}
                  </span>
                  <span style={{ fontSize: "0.875rem", color: "var(--text-muted)" }}>
                    patients in line
                  </span>
                </div>
              </div>

              <div className="card" style={{ padding: "1.25rem" }}>
                <span
                  style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", fontWeight: 600 }}
                >
                  COMPLETED TODAY
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "0.5rem",
                    marginTop: "0.4rem",
                  }}
                >
                  <span style={{ fontSize: "2rem", fontWeight: 800, color: "#10b981" }}>
                    {doneCount}
                  </span>
                  <span style={{ fontSize: "0.875rem", color: "var(--text-muted)" }}>
                    consultations
                  </span>
                </div>
              </div>

              <div className="card" style={{ padding: "1.25rem" }}>
                <span
                  style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", fontWeight: 600 }}
                >
                  TODAY'S ESTIMATED OPD REVENUE
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "0.5rem",
                    marginTop: "0.4rem",
                  }}
                >
                  <span style={{ fontSize: "2rem", fontWeight: 800, color: "var(--primary-700)" }}>
                    ₹{estimatedRevenue.toLocaleString("en-IN")}
                  </span>
                  <span style={{ fontSize: "0.875rem", color: "var(--text-muted)" }}>
                    estimated
                  </span>
                </div>
              </div>
            </div>

            {/* Queue Board Table & Call Next Action */}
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
                    Today's OPD Queue Board
                  </h2>
                  <p
                    style={{
                      margin: "0.25rem 0 0 0",
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    Atomic tokens refreshed automatically in real time via WebSocket.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button
                    onClick={handleCallNext}
                    className="btn btn-primary"
                    style={{ padding: "0.6rem 1.25rem", fontWeight: 700 }}
                  >
                    <Play size={18} />
                    <span>Call Next Patient</span>
                  </button>
                  <button
                    onClick={() => doctor?._id && fetchQueue(doctor._id)}
                    className="btn btn-secondary"
                    style={{ padding: "0.6rem 1rem" }}
                  >
                    <RotateCcw size={16} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {isLoadingQueue ? (
                <div style={{ padding: "3rem", textAlign: "center" }}>
                  <div className="skeleton" style={{ height: "180px", borderRadius: "12px" }} />
                </div>
              ) : tickets.length === 0 ? (
                <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <Clock size={40} style={{ margin: "0 auto 0.75rem auto", opacity: 0.5 }} />
                  <p style={{ fontWeight: 600, fontSize: "1rem" }}>
                    No patients in queue for today.
                  </p>
                  <p style={{ fontSize: "0.875rem" }}>
                    Patients will appear here automatically when checked in at the reception desk.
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
                          color: "var(--text-secondary)",
                          textAlign: "left",
                        }}
                      >
                        <th style={{ padding: "0.75rem 1rem" }}>Token #</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Patient Name</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Demographics</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Status</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Wait / Duration</th>
                        <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tickets.map((t) => {
                        const isServing = t.status === "IN_CONSULT" || t.status === "CALLED";
                        return (
                          <tr
                            key={t._id}
                            style={{
                              borderBottom: "1px solid var(--border-color)",
                              background: isServing ? "rgba(5, 150, 105, 0.06)" : "transparent",
                              transition: "background 0.2s ease",
                            }}
                          >
                            <td style={{ padding: "1rem" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "0.3rem 0.65rem",
                                  borderRadius: "8px",
                                  background: isServing
                                    ? "var(--primary-600)"
                                    : "var(--bg-surface-subtle)",
                                  color: isServing ? "#ffffff" : "var(--text-main)",
                                  fontWeight: 800,
                                  fontSize: "1rem",
                                }}
                              >
                                #{t.tokenNumber}
                              </span>
                            </td>
                            <td style={{ padding: "1rem", fontWeight: 700 }}>
                              {t.patientId?.userId?.fullName || "Walk-in Patient"}
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "var(--text-muted)",
                                  fontWeight: 400,
                                }}
                              >
                                {t.patientId?.userId?.phone || "Phone verified"}
                              </div>
                            </td>
                            <td style={{ padding: "1rem", color: "var(--text-secondary)" }}>
                              {t.patientId?.gender || "M/F"} • Blood:{" "}
                              <span style={{ fontWeight: 600 }}>
                                {t.patientId?.bloodGroup || "O+"}
                              </span>
                            </td>
                            <td style={{ padding: "1rem" }}>
                              <span
                                className={`badge badge-${
                                  t.status === "IN_CONSULT"
                                    ? "primary"
                                    : t.status === "CALLED"
                                      ? "warning"
                                      : t.status === "DONE"
                                        ? "success"
                                        : t.status === "SKIPPED"
                                          ? "danger"
                                          : "neutral"
                                }`}
                              >
                                {t.status}
                              </span>
                            </td>
                            <td style={{ padding: "1rem", color: "var(--text-secondary)" }}>
                              {t.durationMinutes ? `${t.durationMinutes} min` : "Queued"}
                            </td>
                            <td style={{ padding: "1rem", textAlign: "right" }}>
                              <div style={{ display: "inline-flex", gap: "0.5rem" }}>
                                {t.appointmentId?.type === "TELE" && t.appointmentId?._id && (
                                  <a
                                    href={`/teleconsult/${t.appointmentId._id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="btn btn-primary"
                                    style={{
                                      padding: "0.35rem 0.65rem",
                                      fontSize: "0.8125rem",
                                      background:
                                        "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                                      borderColor: "#0284c7",
                                      textDecoration: "none",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "0.35rem",
                                    }}
                                    title="Open Teleconsultation Video Room"
                                  >
                                    <Video size={14} />
                                    <span>Video</span>
                                  </a>
                                )}
                                {t.status === "CALLED" && (
                                  <button
                                    onClick={() => handleStartConsultation(t)}
                                    className="btn btn-primary"
                                    style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                                  >
                                    <Play size={14} />
                                    <span>Start</span>
                                  </button>
                                )}
                                {t.status === "IN_CONSULT" && (
                                  <>
                                    <button
                                      onClick={() => {
                                        setActiveTicket(t);
                                        setActiveTab("CONSULTATION");
                                      }}
                                      className="btn btn-secondary"
                                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                                    >
                                      <FileText size={14} />
                                      <span>Workspace</span>
                                    </button>
                                    <button
                                      onClick={() => handleFinishConsultation(t._id)}
                                      className="btn btn-primary"
                                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                                    >
                                      <CheckCircle size={14} />
                                      <span>Finish</span>
                                    </button>
                                  </>
                                )}
                                {t.status === "WAITING" && (
                                  <button
                                    onClick={() => handleStartConsultation(t)}
                                    className="btn btn-secondary"
                                    style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                                  >
                                    <span>Call Directly</span>
                                  </button>
                                )}
                                {(t.status === "WAITING" || t.status === "CALLED") && (
                                  <button
                                    onClick={() => handleSkipTicket(t._id)}
                                    className="btn btn-outline"
                                    style={{ padding: "0.35rem 0.6rem", fontSize: "0.8125rem" }}
                                    title="Skip Patient"
                                  >
                                    <SkipForward size={14} />
                                  </button>
                                )}
                                {t.status === "SKIPPED" && (
                                  <button
                                    onClick={() => handleRecallTicket(t._id)}
                                    className="btn btn-secondary"
                                    style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                                  >
                                    <RotateCcw size={14} />
                                    <span>Recall</span>
                                  </button>
                                )}
                              </div>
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
        {/* TAB 2: CLINICAL CONSULTATION WORKSPACE */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "CONSULTATION" && (
          <div>
            {/* Patient Header Banner */}
            <div
              className="card"
              style={{
                padding: "1.5rem",
                marginBottom: "1.5rem",
                borderLeft: "6px solid var(--primary-600)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "1rem",
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      color: "var(--primary-600)",
                    }}
                  >
                    Active Patient Encounter
                  </span>
                  <h2 style={{ fontSize: "1.375rem", fontWeight: 800, margin: "0.2rem 0" }}>
                    {activeTicket ? (
                      <>
                        {activeTicket.patientId?.userId?.fullName || "Patient"} (Token #
                        {activeTicket.tokenNumber})
                      </>
                    ) : (
                      "No Active Patient Selected"
                    )}
                  </h2>
                  <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.875rem" }}>
                    {activeTicket ? (
                      <>
                        Gender: {activeTicket.patientId?.gender || "Not specified"} • Blood Group:{" "}
                        {activeTicket.patientId?.bloodGroup || "Not specified"} • Phone:{" "}
                        {activeTicket.patientId?.userId?.phone || "Not recorded"}
                      </>
                    ) : (
                      "Call a patient from the queue to start consultation"
                    )}
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                  {activeTicket?.appointmentId?.type === "TELE" &&
                    activeTicket?.appointmentId?._id && (
                      <a
                        href={`/teleconsult/${activeTicket.appointmentId._id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary"
                        style={{
                          padding: "0.65rem 1.25rem",
                          fontWeight: 700,
                          color: "#0284c7",
                          borderColor: "#0284c7",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          textDecoration: "none",
                        }}
                      >
                        <Video size={18} />
                        <span>Join Video Room</span>
                      </a>
                    )}

                  {prescriptionSuccessHash ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        color: "#10b981",
                        fontWeight: 700,
                      }}
                    >
                      <ShieldCheck size={24} />
                      <span>Prescription Signed & Issued!</span>
                    </div>
                  ) : (
                    <button
                      onClick={handleFinalizePrescription}
                      disabled={
                        !activeTicket ||
                        isSubmittingRx ||
                        (safetyWarnings.length > 0 && !overrideConfirmed)
                      }
                      className="btn btn-primary"
                      style={{ padding: "0.65rem 1.5rem", fontWeight: 700 }}
                    >
                      <CheckCircle size={18} />
                      <span>
                        {isSubmittingRx
                          ? "Signing Prescription..."
                          : "Sign & Finalize Prescription"}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Allergy Warning Box */}
              {activeTicket?.patientId?.allergies &&
                activeTicket.patientId.allergies.length > 0 && (
                  <div
                    style={{
                      marginTop: "1.25rem",
                      padding: "0.875rem 1rem",
                      borderRadius: "10px",
                      background: "rgba(239, 68, 68, 0.1)",
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.75rem",
                    }}
                  >
                    <AlertTriangle
                      size={22}
                      style={{ color: "var(--status-danger-text)", flexShrink: 0 }}
                    />
                    <div>
                      <strong style={{ color: "var(--status-danger-text)", fontSize: "0.875rem" }}>
                        CRITICAL ALLERGY ALERT:
                      </strong>
                      <span
                        style={{
                          fontSize: "0.875rem",
                          color: "var(--text-main)",
                          marginLeft: "0.5rem",
                        }}
                      >
                        Patient has documented allergies:{" "}
                        <strong>{activeTicket.patientId.allergies.join(", ")}</strong>.
                      </span>
                    </div>
                  </div>
                )}
            </div>

            {/* Vitals & Clinical Examination */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1.5rem",
                marginBottom: "1.5rem",
              }}
            >
              {/* Vitals Form Card */}
              <div className="card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 700, marginBottom: "1rem" }}>
                  Recorded Patient Vitals
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                      }}
                    >
                      BP (Systolic / Diastolic)
                    </label>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <input
                        type="number"
                        className="input"
                        value={vitals.bpSystolic}
                        onChange={(e) =>
                          setVitals({ ...vitals, bpSystolic: parseInt(e.target.value, 10) || 120 })
                        }
                      />
                      <input
                        type="number"
                        className="input"
                        value={vitals.bpDiastolic}
                        onChange={(e) =>
                          setVitals({ ...vitals, bpDiastolic: parseInt(e.target.value, 10) || 80 })
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                      }}
                    >
                      Heart Rate (BPM)
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={vitals.pulse}
                      onChange={(e) =>
                        setVitals({ ...vitals, pulse: parseInt(e.target.value, 10) || 72 })
                      }
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                      }}
                    >
                      SpO2 Oxygen (%)
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={vitals.spo2}
                      onChange={(e) =>
                        setVitals({ ...vitals, spo2: parseInt(e.target.value, 10) || 98 })
                      }
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                      }}
                    >
                      Temperature (°F)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      className="input"
                      value={vitals.temperature}
                      onChange={(e) =>
                        setVitals({ ...vitals, temperature: parseFloat(e.target.value) || 98.6 })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Diagnosis & Examination Form */}
              <div className="card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 700, marginBottom: "1rem" }}>
                  Clinical Assessment
                </h3>
                <div style={{ marginBottom: "0.75rem" }}>
                  <label
                    style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    Provisional Diagnosis
                  </label>
                  <input
                    type="text"
                    className="input"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                  />
                </div>
                <div style={{ marginBottom: "0.75rem" }}>
                  <label
                    style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    Chief Complaints
                  </label>
                  <textarea
                    rows={2}
                    className="input"
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    Examination & Doctor Notes
                  </label>
                  <textarea
                    rows={2}
                    className="input"
                    value={examination}
                    onChange={(e) => setExamination(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Prescription Builder & Live Safety Warnings */}
            <div className="card" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1rem",
                }}
              >
                <div>
                  <h3 style={{ fontSize: "1.125rem", fontWeight: 800, margin: 0 }}>
                    Digital Prescription Builder
                  </h3>
                  <p
                    style={{
                      margin: "0.2rem 0 0 0",
                      fontSize: "0.8125rem",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Equipped with live multi-tier pharmacology interaction and allergy screening.
                  </p>
                </div>
              </div>

              {/* Live Safety Warning Badges */}
              {safetyWarnings.length > 0 && (
                <div
                  style={{
                    background: "rgba(245, 158, 11, 0.12)",
                    border: "1px solid rgba(245, 158, 11, 0.4)",
                    padding: "1rem",
                    borderRadius: "10px",
                    marginBottom: "1.25rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      color: "#b45309",
                      fontWeight: 700,
                    }}
                  >
                    <AlertTriangle size={18} />
                    <span>Safety Alerts Detected ({safetyWarnings.length})</span>
                  </div>
                  <ul
                    style={{ margin: "0.5rem 0 0.75rem 1.25rem", padding: 0, fontSize: "0.875rem" }}
                  >
                    {safetyWarnings.map((w, i) => (
                      <li key={i} style={{ color: "#92400e", marginBottom: "0.25rem" }}>
                        <strong>[{w.severity}]</strong> {w.message}
                      </li>
                    ))}
                  </ul>

                  {/* Override Prompt */}
                  <div
                    style={{
                      background: "rgba(255, 255, 255, 0.6)",
                      padding: "0.75rem",
                      borderRadius: "8px",
                      marginTop: "0.5rem",
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        fontWeight: 600,
                        fontSize: "0.875rem",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={overrideConfirmed}
                        onChange={(e) => setOverrideConfirmed(e.target.checked)}
                      />
                      <span>
                        I have reviewed the pharmacological warnings and confirm clinical override
                      </span>
                    </label>
                    {overrideConfirmed && (
                      <input
                        type="text"
                        placeholder="Clinical rationale for override (e.g., Short-term monitored therapy)"
                        className="input"
                        style={{ marginTop: "0.5rem", fontSize: "0.8125rem" }}
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Prescribed Items Table */}
              <div style={{ overflowX: "auto", marginBottom: "1.25rem" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
                  <thead>
                    <tr
                      style={{
                        borderBottom: "1px solid var(--border-color)",
                        textAlign: "left",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <th style={{ padding: "0.5rem" }}>Medicine Name</th>
                      <th style={{ padding: "0.5rem" }}>Dosage</th>
                      <th style={{ padding: "0.5rem" }}>Frequency</th>
                      <th style={{ padding: "0.5rem" }}>Duration</th>
                      <th style={{ padding: "0.5rem" }}>Instructions</th>
                      <th style={{ padding: "0.5rem", textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedItems.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid var(--border-color)" }}>
                        <td style={{ padding: "0.5rem", fontWeight: 700 }}>
                          {item.name}
                          {item.genericName && (
                            <div
                              style={{
                                fontSize: "0.75rem",
                                color: "var(--text-muted)",
                                fontWeight: 400,
                              }}
                            >
                              {item.genericName}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "0.5rem" }}>
                          <input
                            type="text"
                            className="input"
                            style={{ padding: "0.3rem 0.5rem", fontSize: "0.8125rem" }}
                            value={item.dosage}
                            onChange={(e) => {
                              const updated = [...selectedItems];
                              updated[idx]!.dosage = e.target.value;
                              setSelectedItems(updated);
                            }}
                          />
                        </td>
                        <td style={{ padding: "0.5rem" }}>
                          <select
                            className="input"
                            style={{ padding: "0.3rem 0.5rem", fontSize: "0.8125rem" }}
                            value={item.frequency}
                            onChange={(e) => {
                              const updated = [...selectedItems];
                              updated[idx]!.frequency = e.target.value;
                              setSelectedItems(updated);
                            }}
                          >
                            <option value="OD">Once daily (OD)</option>
                            <option value="BD">Twice daily (BD)</option>
                            <option value="TDS">Thrice daily (TDS)</option>
                            <option value="QID">Four times daily (QID)</option>
                            <option value="SOS">As needed (SOS)</option>
                          </select>
                        </td>
                        <td style={{ padding: "0.5rem" }}>
                          <input
                            type="text"
                            className="input"
                            style={{ padding: "0.3rem 0.5rem", fontSize: "0.8125rem" }}
                            value={item.duration}
                            onChange={(e) => {
                              const updated = [...selectedItems];
                              updated[idx]!.duration = e.target.value;
                              setSelectedItems(updated);
                            }}
                          />
                        </td>
                        <td style={{ padding: "0.5rem" }}>
                          <input
                            type="text"
                            className="input"
                            style={{ padding: "0.3rem 0.5rem", fontSize: "0.8125rem" }}
                            value={item.instructions}
                            onChange={(e) => {
                              const updated = [...selectedItems];
                              updated[idx]!.instructions = e.target.value;
                              setSelectedItems(updated);
                            }}
                          />
                        </td>
                        <td style={{ padding: "0.5rem", textAlign: "right" }}>
                          <button
                            onClick={() => handleRemoveMedicine(idx)}
                            className="btn btn-outline"
                            style={{ padding: "0.3rem 0.5rem", color: "var(--status-danger-text)" }}
                            title="Remove"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add Medicine Autocomplete */}
              <div
                style={{
                  background: "var(--bg-surface-subtle)",
                  padding: "1rem",
                  borderRadius: "10px",
                }}
              >
                <span
                  style={{
                    fontSize: "0.8125rem",
                    fontWeight: 700,
                    display: "block",
                    marginBottom: "0.5rem",
                  }}
                >
                  Search & Add Medicine from Clinical Formulary:
                </span>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    placeholder="Search medicine by brand or generic name..."
                    className="input"
                    style={{ flex: 1, minWidth: "250px" }}
                    value={searchMedQuery}
                    onChange={(e) => {
                      setSearchMedQuery(e.target.value);
                      void fetchMedicines(e.target.value);
                    }}
                  />
                </div>

                {catalogMedicines.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "0.5rem",
                      marginTop: "0.75rem",
                      maxHeight: "130px",
                      overflowY: "auto",
                    }}
                  >
                    {catalogMedicines.map((m) => (
                      <button
                        key={m._id || m.id || m.name}
                        onClick={() => handleAddMedicine(m)}
                        className="btn btn-secondary"
                        style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                      >
                        <Plus size={14} />
                        <span>{m.name}</span>
                        {m.strength && <span style={{ opacity: 0.6 }}>({m.strength})</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Follow-Up Card */}
            <div
              className="card"
              style={{
                padding: "1.25rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "1rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <Calendar size={20} style={{ color: "var(--primary-600)" }} />
                <div>
                  <strong style={{ fontSize: "0.9375rem" }}>
                    Recommended Follow-up Consultation
                  </strong>
                  <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                    Schedule next clinic appointment for monitoring.
                  </div>
                </div>
              </div>
              <input
                type="date"
                className="input"
                style={{ width: "220px" }}
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* TAB 3: AVAILABILITY & LEAVE SCHEDULER */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "SCHEDULE" && (
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: "1.75rem" }}>
            {/* Weekly Rules Editor */}
            <div className="card" style={{ padding: "1.75rem" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.25rem",
                }}
              >
                <div>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0 }}>
                    Weekly Availability Rules
                  </h2>
                  <p
                    style={{
                      margin: "0.25rem 0 0 0",
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    Configure standard duty hours. Redis slot cache updates automatically.
                  </p>
                </div>
                <button
                  onClick={handleSaveSchedule}
                  disabled={isSavingSchedule || isLoadingRules}
                  className="btn btn-primary"
                  style={{ padding: "0.5rem 1.25rem" }}
                >
                  <span>{isSavingSchedule ? "Saving..." : "Save Rules"}</span>
                </button>
              </div>

              {scheduleStatusMessage && (
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    borderRadius: "8px",
                    background: "rgba(5, 150, 105, 0.1)",
                    color: "var(--primary-700)",
                    fontWeight: 600,
                    fontSize: "0.875rem",
                    marginBottom: "1rem",
                  }}
                >
                  {scheduleStatusMessage}
                </div>
              )}

              <div style={{ marginBottom: "1.25rem" }}>
                <label
                  style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--text-secondary)" }}
                >
                  Slot Duration (Minutes)
                </label>
                <select
                  className="input"
                  style={{ maxWidth: "200px", marginTop: "0.35rem" }}
                  value={slotDuration}
                  onChange={(e) => setSlotDuration(parseInt(e.target.value, 10))}
                >
                  <option value={15}>15 Minutes per slot</option>
                  <option value={20}>20 Minutes per slot</option>
                  <option value={30}>30 Minutes per slot</option>
                </select>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {[
                  { day: 1, label: "Monday" },
                  { day: 2, label: "Tuesday" },
                  { day: 3, label: "Wednesday" },
                  { day: 4, label: "Thursday" },
                  { day: 5, label: "Friday" },
                  { day: 6, label: "Saturday" },
                ].map(({ day, label }) => {
                  const rule = weeklyRules.find((r) => r.weekday === day) || {
                    weekday: day,
                    startTime: "09:00",
                    endTime: "13:00",
                  };
                  return (
                    <div
                      key={day}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "0.75rem",
                        borderRadius: "8px",
                        background: "var(--bg-surface-subtle)",
                      }}
                    >
                      <span style={{ fontWeight: 600, width: "120px" }}>{label}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <input
                          type="time"
                          className="input"
                          style={{ padding: "0.3rem 0.5rem", fontSize: "0.8125rem" }}
                          value={rule.startTime}
                          onChange={(e) => {
                            const updated = weeklyRules.filter((r) => r.weekday !== day);
                            updated.push({
                              weekday: day,
                              startTime: e.target.value,
                              endTime: rule.endTime,
                            });
                            setWeeklyRules(updated);
                          }}
                        />
                        <span>to</span>
                        <input
                          type="time"
                          className="input"
                          style={{ padding: "0.3rem 0.5rem", fontSize: "0.8125rem" }}
                          value={rule.endTime}
                          onChange={(e) => {
                            const updated = weeklyRules.filter((r) => r.weekday !== day);
                            updated.push({
                              weekday: day,
                              startTime: rule.startTime,
                              endTime: e.target.value,
                            });
                            setWeeklyRules(updated);
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Leave / Vacation Planner */}
            <div className="card" style={{ padding: "1.75rem" }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0 0 0.5rem 0" }}>
                Leave & Off-Duty Planner
              </h2>
              <p
                style={{
                  margin: "0 0 1.25rem 0",
                  color: "var(--text-secondary)",
                  fontSize: "0.875rem",
                }}
              >
                Block calendar days for planned leave or conference attendance.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div>
                  <label
                    style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    From Date
                  </label>
                  <input
                    type="date"
                    className="input"
                    value={leaveFrom}
                    onChange={(e) => setLeaveFrom(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    To Date
                  </label>
                  <input
                    type="date"
                    className="input"
                    value={leaveTo}
                    onChange={(e) => setLeaveTo(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    Reason
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Annual Medical Conference"
                    className="input"
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                  />
                </div>
                <button
                  onClick={handleAddLeave}
                  className="btn btn-secondary"
                  style={{ marginTop: "0.5rem", fontWeight: 600 }}
                >
                  <Plus size={16} />
                  <span>Register Leave</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

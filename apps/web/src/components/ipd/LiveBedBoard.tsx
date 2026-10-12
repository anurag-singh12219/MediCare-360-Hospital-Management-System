import React, { useState, useEffect } from "react";
import { apiClient } from "../../api/client.js";
import { useSocket } from "../../context/SocketContext.js";
import { BedOccupancyStats } from "@medicare360/shared";

interface BedItem {
  _id: string;
  bedNumber: string;
  ward: string;
  dailyRate: number;
  status: "FREE" | "OCCUPIED" | "CLEANING";
  patientName?: string | null;
  patientPhone?: string | null;
  admittedAt?: string | null;
  notes?: string | null;
  currentAdmissionId?: {
    _id: string;
    admissionReason?: string;
    admittedAt?: string;
  } | null;
}

interface LiveBedBoardProps {
  userRole?: string;
}

export const LiveBedBoard: React.FC<LiveBedBoardProps> = ({ userRole = "ADMIN" }) => {
  const canManageBeds =
    userRole === "ADMIN" || userRole === "RECEPTIONIST" || userRole === "DOCTOR";
  const { socket } = useSocket();

  const [beds, setBeds] = useState<BedItem[]>([]);
  const [stats, setStats] = useState<BedOccupancyStats | null>(null);
  const [selectedWard, setSelectedWard] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);

  // Modal States
  const [admitModalBed, setAdmitModalBed] = useState<BedItem | null>(null);
  const [transferModalBed, setTransferModalBed] = useState<BedItem | null>(null);
  const [dischargeModalBed, setDischargeModalBed] = useState<BedItem | null>(null);

  // Form States
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [admissionReason, setAdmissionReason] = useState("");
  const [admitNotes, setAdmitNotes] = useState("");

  const [targetBedId, setTargetBedId] = useState("");
  const [transferReason, setTransferReason] = useState("");

  const [dischargeDiagnosis, setDischargeDiagnosis] = useState("");
  const [dischargeNotes, setDischargeNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "RAZORPAY" | "PENDING">("CASH");

  // Post-discharge result
  const [dischargeResult, setDischargeResult] = useState<{
    admissionId: string;
    invoiceNumber?: string;
    totalBedCharges?: number;
    totalDays?: number;
  } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [bedsRes, statsRes] = await Promise.all([
        apiClient.get("/beds"),
        apiClient.get("/beds/stats"),
      ]);
      if (bedsRes.data?.success) {
        setBeds(bedsRes.data.data.beds || []);
      }
      if (statsRes.data?.success) {
        setStats(statsRes.data.data);
      }
    } catch (err) {
      console.error("Failed to fetch bed board data", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  // Real-time socket listener for live multi-browser synchronization
  useEffect(() => {
    if (!socket) return;

    socket.emit("bed:subscribe");

    const handleBedUpdated = (payload: unknown) => {
      const p = payload as { bedNumber?: string; status?: string };
      setNotificationMsg(
        `Bed ${p.bedNumber || "status"} updated to ${p.status || "new state"} via live sync`
      );
      setTimeout(() => setNotificationMsg(null), 4000);
      void fetchData();
    };

    socket.on("bed:updated", handleBedUpdated);
    socket.on("bed:admitted", handleBedUpdated);
    socket.on("bed:transferred", handleBedUpdated);
    socket.on("bed:discharged", handleBedUpdated);
    socket.on("bed:cleaned", handleBedUpdated);

    return () => {
      socket.emit("bed:unsubscribe");
      socket.off("bed:updated", handleBedUpdated);
      socket.off("bed:admitted", handleBedUpdated);
      socket.off("bed:transferred", handleBedUpdated);
      socket.off("bed:discharged", handleBedUpdated);
      socket.off("bed:cleaned", handleBedUpdated);
    };
  }, [socket]);

  // Actions
  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admitModalBed) return;
    setIsSubmitting(true);
    try {
      const res = await apiClient.post("/beds/admit", {
        bedId: admitModalBed._id,
        patientName,
        patientPhone: patientPhone || undefined,
        admissionReason,
        notes: admitNotes || undefined,
      });
      if (res.data?.success) {
        setAdmitModalBed(null);
        setPatientName("");
        setPatientPhone("");
        setAdmissionReason("");
        setAdmitNotes("");
        await fetchData();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Admission failed. Bed might be occupied.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModalBed || !targetBedId) return;
    setIsSubmitting(true);
    try {
      const res = await apiClient.post("/beds/transfer", {
        fromBedId: transferModalBed._id,
        toBedId: targetBedId,
        reason: transferReason,
      });
      if (res.data?.success) {
        setTransferModalBed(null);
        setTargetBedId("");
        setTransferReason("");
        await fetchData();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Transfer failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeModalBed) return;
    setIsSubmitting(true);
    try {
      const res = await apiClient.post("/beds/discharge", {
        bedId: dischargeModalBed._id,
        dischargeDiagnosis,
        dischargeNotes,
        followUpDate: followUpDate || undefined,
        paymentMethod,
      });
      if (res.data?.success) {
        const admission = res.data.data.admission;
        const invoice = res.data.data.invoice;
        setDischargeResult({
          admissionId: admission._id,
          invoiceNumber: invoice?.invoiceNumber,
          totalBedCharges: admission.totalBedCharges,
          totalDays: admission.totalDays,
        });
        setDischargeModalBed(null);
        setDischargeDiagnosis("");
        setDischargeNotes("");
        setFollowUpDate("");
        await fetchData();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Discharge failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkCleaned = async (bedId: string) => {
    try {
      const res = await apiClient.patch(`/beds/${bedId}/clean`);
      if (res.data?.success) {
        await fetchData();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Failed to mark bed cleaned.");
    }
  };

  const downloadDischargeSummary = async (admissionId: string) => {
    try {
      const response = await apiClient.get(
        `/beds/admissions/${admissionId}/discharge-summary`,
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `discharge-summary-${admissionId}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Failed to download discharge summary.");
    }
  };

  // Filtered beds
  const filteredBeds = selectedWard === "ALL" ? beds : beds.filter((b) => b.ward === selectedWard);

  const availableFreeBeds = beds.filter(
    (b) => b.status === "FREE" && b._id !== transferModalBed?._id
  );

  return (
    <div>
      {/* Live Sync Banner */}
      {notificationMsg && (
        <div
          style={{
            background: "#ecfdf5",
            color: "#065f46",
            border: "1px solid #a7f3d0",
            padding: "0.75rem 1rem",
            borderRadius: "8px",
            marginBottom: "1rem",
            fontSize: "0.875rem",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          <span style={{ fontSize: "1rem" }}>⚡</span> {notificationMsg}
        </div>
      )}

      {/* Occupancy Statistics Cards */}
      {stats && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "1rem",
            marginBottom: "1.5rem",
          }}
        >
          <div className="card" style={{ padding: "1.25rem", textAlign: "center" }}>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
              TOTAL IPD BEDS
            </div>
            <div style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: "0.25rem" }}>
              {stats.totalBeds}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              Across {stats.wardBreakdown.length} Wards
            </div>
          </div>

          <div
            className="card"
            style={{
              padding: "1.25rem",
              textAlign: "center",
              borderTop: "3px solid #ef4444",
            }}
          >
            <div style={{ fontSize: "0.8rem", color: "#dc2626", fontWeight: 600 }}>
              OCCUPIED BEDS
            </div>
            <div
              style={{
                fontSize: "1.75rem",
                fontWeight: 800,
                color: "#dc2626",
                marginTop: "0.25rem",
              }}
            >
              {stats.occupiedBeds}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              Occupancy: {stats.occupancyRate}%
            </div>
          </div>

          <div
            className="card"
            style={{
              padding: "1.25rem",
              textAlign: "center",
              borderTop: "3px solid #10b981",
            }}
          >
            <div style={{ fontSize: "0.8rem", color: "#059669", fontWeight: 600 }}>
              AVAILABLE (FREE)
            </div>
            <div
              style={{
                fontSize: "1.75rem",
                fontWeight: 800,
                color: "#059669",
                marginTop: "0.25rem",
              }}
            >
              {stats.freeBeds}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              Ready for immediate admission
            </div>
          </div>

          <div
            className="card"
            style={{
              padding: "1.25rem",
              textAlign: "center",
              borderTop: "3px solid #f59e0b",
            }}
          >
            <div style={{ fontSize: "0.8rem", color: "#d97706", fontWeight: 600 }}>
              UNDER CLEANING
            </div>
            <div
              style={{
                fontSize: "1.75rem",
                fontWeight: 800,
                color: "#d97706",
                marginTop: "0.25rem",
              }}
            >
              {stats.cleaningBeds}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              Sanitization & turnover
            </div>
          </div>
        </div>
      )}

      {/* Ward Filter Toolbar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
          marginBottom: "1.25rem",
        }}
      >
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${selectedWard === "ALL" ? "btn-primary" : "btn-outline"}`}
            style={{ fontSize: "0.85rem", padding: "0.4rem 0.85rem" }}
            onClick={() => setSelectedWard("ALL")}
          >
            All Wards ({beds?.length || 0})
          </button>
          {stats?.wardBreakdown?.map((w) => (
            <button
              key={w.ward}
              type="button"
              className={`btn ${selectedWard === w.ward ? "btn-primary" : "btn-outline"}`}
              style={{ fontSize: "0.85rem", padding: "0.4rem 0.85rem" }}
              onClick={() => setSelectedWard(w.ward)}
            >
              {w.ward} ({w.occupied}/{w.total})
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-outline"
          style={{ fontSize: "0.85rem", padding: "0.4rem 0.85rem" }}
          onClick={() => void fetchData()}
        >
          🔄 Refresh Bed Board
        </button>
      </div>

      {/* Bed Grid Display */}
      {isLoading ? (
        <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-secondary)" }}>
          Loading live ward occupancy...
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: "1rem",
          }}
        >
          {filteredBeds.map((bed) => {
            const isFree = bed.status === "FREE";
            const isOccupied = bed.status === "OCCUPIED";
            const isCleaning = bed.status === "CLEANING";

            const borderCol = isFree ? "#10b981" : isOccupied ? "#f43f5e" : "#f59e0b";
            const bgBadge = isFree ? "#ecfdf5" : isOccupied ? "#fff1f2" : "#fef3c7";
            const textBadge = isFree ? "#065f46" : isOccupied ? "#9f1239" : "#92400e";

            return (
              <div
                key={bed._id}
                className="card"
                style={{
                  padding: "1rem",
                  borderLeft: `5px solid ${borderCol}`,
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontWeight: 800, fontSize: "1.1rem" }}>{bed.bedNumber}</span>
                    <span
                      style={{
                        padding: "0.2rem 0.5rem",
                        borderRadius: "999px",
                        fontSize: "0.7rem",
                        fontWeight: 700,
                        backgroundColor: bgBadge,
                        color: textBadge,
                      }}
                    >
                      {bed.status}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: "0.8rem",
                      color: "var(--text-secondary)",
                      marginTop: "0.25rem",
                    }}
                  >
                    {bed.ward} • ₹{bed.dailyRate.toLocaleString("en-IN")}/day
                  </div>
                  {isOccupied && (
                    <div
                      style={{
                        marginTop: "0.75rem",
                        padding: "0.5rem",
                        backgroundColor: "#f9fafb",
                        borderRadius: "6px",
                        fontSize: "0.8rem",
                      }}
                    >
                      <div style={{ fontWeight: 700, color: "#111827" }}>
                        👤 {bed.patientName || "Admitted Patient"}
                      </div>
                      {bed.admittedAt && (
                        <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem" }}>
                          Admitted: {new Date(bed.admittedAt).toLocaleDateString("en-IN")}
                        </div>
                      )}
                      {bed.patientPhone && (
                        <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem" }}>
                          📞 {bed.patientPhone}
                        </div>
                      )}
                    </div>
                  )}
                  {isCleaning && (
                    <div
                      style={{
                        marginTop: "0.75rem",
                        padding: "0.5rem",
                        backgroundColor: "#fef3c7",
                        color: "#92400e",
                        borderRadius: "6px",
                        fontSize: "0.75rem",
                      }}
                    >
                      🧹 Sanitization in progress. Awaiting linen change.
                    </div>
                  )}
                  {/* Actions */}
                  {canManageBeds && (
                    <div
                      style={{
                        marginTop: "1rem",
                        display: "flex",
                        gap: "0.4rem",
                        flexWrap: "wrap",
                      }}
                    >
                      {isFree && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ width: "100%", fontSize: "0.8rem", padding: "0.4rem" }}
                          onClick={() => setAdmitModalBed(bed)}
                        >
                          + Admit Patient
                        </button>
                      )}

                      {isOccupied && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ flex: 1, fontSize: "0.75rem", padding: "0.35rem" }}
                            onClick={() => setTransferModalBed(bed)}
                          >
                            Transfer
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{
                              flex: 1,
                              fontSize: "0.75rem",
                              padding: "0.35rem",
                              backgroundColor: "#f43f5e",
                              color: "white",
                            }}
                            onClick={() => setDischargeModalBed(bed)}
                          >
                            Discharge
                          </button>
                        </>
                      )}

                      {isCleaning && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{
                            width: "100%",
                            fontSize: "0.8rem",
                            padding: "0.4rem",
                            borderColor: "#10b981",
                            color: "#059669",
                          }}
                          onClick={() => void handleMarkCleaned(bed._id)}
                        >
                          ✓ Mark Cleaned & Ready
                        </button>
                      )}
                    </div>
                  )}{" "}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Discharge Success Card Modal */}
      {dischargeResult && (
        <div className="modal-backdrop">
          <div className="card modal-content" style={{ maxWidth: "480px", textAlign: "center" }}>
            <div style={{ fontSize: "2.5rem" }}>🎉</div>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0.5rem 0" }}>
              Patient Successfully Discharged!
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>
              The bed has been transitioned to <strong>CLEANING</strong> and an official inpatient
              tax invoice has been generated.
            </p>

            <div
              style={{
                margin: "1.25rem 0",
                padding: "1rem",
                backgroundColor: "#f8fafc",
                borderRadius: "8px",
                textAlign: "left",
                fontSize: "0.85rem",
              }}
            >
              <div>
                <strong>Duration of Stay:</strong> {dischargeResult.totalDays} Day(s)
              </div>
              <div>
                <strong>Total Inpatient Charges:</strong> ₹
                {dischargeResult.totalBedCharges?.toLocaleString("en-IN")}
              </div>
              {dischargeResult.invoiceNumber && (
                <div>
                  <strong>Invoice Issued:</strong> {dischargeResult.invoiceNumber}
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "center" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => downloadDischargeSummary(dischargeResult.admissionId)}
              >
                📄 Download Discharge Summary PDF
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setDischargeResult(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admit Patient Modal */}
      {admitModalBed && (
        <div className="modal-backdrop">
          <div className="card modal-content" style={{ maxWidth: "480px" }}>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
              Inpatient Admission – {admitModalBed.bedNumber} ({admitModalBed.ward})
            </h2>
            <form onSubmit={handleAdmit}>
              <div style={{ marginBottom: "0.75rem" }}>
                <label className="label">Patient Full Name *</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="e.g. Rahul Sharma"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: "0.75rem" }}>
                <label className="label">Contact Phone</label>
                <input
                  type="text"
                  className="input"
                  placeholder="+91 9876543210"
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: "0.75rem" }}>
                <label className="label">Reason for Admission *</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="e.g. Acute abdominal pain / Post-operative care"
                  value={admissionReason}
                  onChange={(e) => setAdmissionReason(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: "1rem" }}>
                <label className="label">Admission Notes</label>
                <textarea
                  className="input"
                  rows={2}
                  placeholder="Initial vitals or clinical remarks..."
                  value={admitNotes}
                  onChange={(e) => setAdmitNotes(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setAdmitModalBed(null)}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="btn btn-primary">
                  {isSubmitting ? "Admitting..." : "Confirm Admission"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Bed Modal */}
      {transferModalBed && (
        <div className="modal-backdrop">
          <div className="card modal-content" style={{ maxWidth: "480px" }}>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
              Transfer Bed – {transferModalBed.bedNumber} ({transferModalBed.patientName})
            </h2>
            <form onSubmit={handleTransfer}>
              <div style={{ marginBottom: "0.75rem" }}>
                <label className="label">Select Destination Bed (Available) *</label>
                <select
                  required
                  className="input"
                  value={targetBedId}
                  onChange={(e) => setTargetBedId(e.target.value)}
                >
                  <option value="">-- Choose Free Bed --</option>
                  {availableFreeBeds.map((fb) => (
                    <option key={fb._id} value={fb._id}>
                      {fb.bedNumber} ({fb.ward}) – ₹{fb.dailyRate}/day
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: "1rem" }}>
                <label className="label">Clinical Reason for Transfer *</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="e.g. Shifted to ICU for advanced ventilation"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTransferModalBed(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !targetBedId}
                  className="btn btn-primary"
                >
                  {isSubmitting ? "Transferring..." : "Confirm Bed Transfer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discharge Patient Modal */}
      {dischargeModalBed && (
        <div className="modal-backdrop">
          <div className="card modal-content" style={{ maxWidth: "520px" }}>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
              Inpatient Discharge – {dischargeModalBed.bedNumber} ({dischargeModalBed.patientName})
            </h2>
            <form onSubmit={handleDischarge}>
              <div style={{ marginBottom: "0.75rem" }}>
                <label className="label">Final Discharge Diagnosis *</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="e.g. Acute gastroenteritis resolved, clinically stable"
                  value={dischargeDiagnosis}
                  onChange={(e) => setDischargeDiagnosis(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: "0.75rem" }}>
                <label className="label">Discharge Summary & Instructions *</label>
                <textarea
                  required
                  className="input"
                  rows={3}
                  placeholder="Clinical recovery notes, medications, dietary instructions..."
                  value={dischargeNotes}
                  onChange={(e) => setDischargeNotes(e.target.value)}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <div style={{ marginBottom: "1rem" }}>
                  <label className="label">OPD Follow-Up Date</label>
                  <input
                    type="date"
                    className="input"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                  />
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <label className="label">Payment Method</label>
                  <select
                    className="input"
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as "CASH" | "RAZORPAY" | "PENDING")
                    }
                  >
                    <option value="CASH">Counter Cash</option>
                    <option value="RAZORPAY">POS / Razorpay</option>
                    <option value="PENDING">Bill Later (TPA / Insurance)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setDischargeModalBed(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn"
                  style={{ backgroundColor: "#f43f5e", color: "white" }}
                >
                  {isSubmitting ? "Processing..." : "Complete Discharge & Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

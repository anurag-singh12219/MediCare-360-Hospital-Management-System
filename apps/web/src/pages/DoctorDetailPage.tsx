import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { apiClient } from "../api/client.js";
import {
  Calendar,
  Clock,
  ShieldCheck,
  MapPin,
  ChevronRight,
  ArrowLeft,
  AlertCircle,
} from "lucide-react";

interface SlotItem {
  startAt: string;
  endAt: string;
  available: boolean;
}

interface DoctorInfo {
  id: string;
  specialization: string;
  qualifications: string;
  experienceYears: number;
  consultationFee: number;
  slotDurationMin?: number;
  department?: {
    name: string;
  };
  user?: {
    fullName: string;
  };
}

export const DoctorDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState<DoctorInfo | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date();
    // Default to tomorrow so slot is strictly in the future during testing
    today.setDate(today.getDate() + 1);
    return today.toISOString().split("T")[0]!;
  });
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(true);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);

  // Generate next 14 dates
  const nextDates = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1); // starting tomorrow
    return {
      iso: d.toISOString().split("T")[0]!,
      dayName: d.toLocaleDateString("en-IN", { weekday: "short" }),
      dayNumber: d.getDate(),
      month: d.toLocaleDateString("en-IN", { month: "short" }),
    };
  });

  // Fetch Doctor
  useEffect(() => {
    const fetchDoc = async () => {
      try {
        const res = await apiClient.get(`/doctors/${id}`);
        if (res.data?.success) {
          setDoctor(res.data.data.doctor);
        }
      } catch (err: unknown) {
        console.error("Failed to load doctor profile", err);
      } finally {
        setIsLoadingDoc(false);
      }
    };
    if (id) void fetchDoc();
  }, [id]);

  // Fetch Slots when date changes
  useEffect(() => {
    const fetchSlots = async () => {
      if (!id || !selectedDate) return;
      setIsLoadingSlots(true);
      try {
        const res = await apiClient.get(`/doctors/${id}/slots`, {
          params: { date: selectedDate },
        });
        if (res.data?.success) {
          setSlots(res.data.data.slots || []);
        }
      } catch (err: unknown) {
        console.error("Failed to load slots", err);
      } finally {
        setIsLoadingSlots(false);
      }
    };
    void fetchSlots();
  }, [id, selectedDate]);

  const getIstHour = (iso: string) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).formatToParts(new Date(iso));
    const hourPart = parts.find((p) => p.type === "hour");
    return hourPart ? parseInt(hourPart.value, 10) : new Date(iso).getHours();
  };

  const morningSlots = slots.filter((s) => getIstHour(s.startAt) < 13);
  const afternoonSlots = slots.filter((s) => getIstHour(s.startAt) >= 13);

  const handleProceedBooking = () => {
    if (!selectedSlot || !doctor) return;
    navigate(`/book?doctorId=${doctor.id}&slot=${encodeURIComponent(selectedSlot)}&type=CONSULT`);
  };

  const formatSlotTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });
  };

  if (isLoadingDoc) {
    return (
      <div className="container" style={{ padding: "4rem 1.25rem" }}>
        <div
          className="skeleton"
          style={{ height: "240px", borderRadius: "16px", marginBottom: "2rem" }}
        />
        <div className="skeleton" style={{ height: "300px", borderRadius: "16px" }} />
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="container" style={{ padding: "4rem 1.25rem", textAlign: "center" }}>
        <AlertCircle
          size={48}
          style={{ color: "var(--status-danger-text)", margin: "0 auto 1rem auto" }}
        />
        <h2>Doctor Not Found</h2>
        <Link to="/doctors" className="btn btn-primary" style={{ marginTop: "1rem" }}>
          Back to Doctor Directory
        </Link>
      </div>
    );
  }

  const docName = doctor.user?.fullName || "Senior Specialist";
  const deptName = doctor.department?.name || doctor.specialization;

  return (
    <div style={{ paddingTop: "2rem", paddingBottom: "4rem" }}>
      <div className="container">
        {/* Breadcrumb Navigation */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            marginBottom: "1.5rem",
            fontSize: "0.875rem",
            color: "var(--text-muted)",
          }}
        >
          <Link
            to="/doctors"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.25rem",
              color: "var(--primary-600)",
            }}
          >
            <ArrowLeft size={14} /> Back to Specialists
          </Link>
          <span>/</span>
          <span>{docName}</span>
        </div>

        {/* Doctor Header Banner Card */}
        <div
          className="card"
          style={{
            padding: "2rem",
            marginBottom: "2.5rem",
            display: "flex",
            gap: "2rem",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <div
            style={{
              width: "120px",
              height: "120px",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
              backgroundColor: "var(--primary-100)",
              flexShrink: 0,
            }}
          >
            <img
              src="/seed-images/D1.png"
              alt={docName}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>

          <div style={{ flex: 1, minWidth: "260px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "0.35rem",
              }}
            >
              <span className="badge badge-success">
                <ShieldCheck size={13} /> Verified Specialist
              </span>
              <span className="badge badge-info">NABH Certified OPD</span>
            </div>

            <h1
              style={{
                fontSize: "1.75rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "0.25rem",
              }}
            >
              {docName}
            </h1>
            <div
              style={{
                fontSize: "1rem",
                fontWeight: 700,
                color: "var(--primary-700)",
                marginBottom: "0.25rem",
              }}
            >
              {deptName}
            </div>
            <div
              style={{
                fontSize: "0.875rem",
                color: "var(--text-secondary)",
                marginBottom: "0.75rem",
              }}
            >
              {doctor.qualifications} • {doctor.experienceYears} Years Clinical Experience
            </div>

            <div
              style={{
                display: "flex",
                gap: "1.5rem",
                flexWrap: "wrap",
                fontSize: "0.875rem",
                color: "var(--text-secondary)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <MapPin size={15} style={{ color: "var(--primary-600)" }} />
                <span>Sector 44 OPD Chamber #302</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <Clock size={15} style={{ color: "var(--primary-600)" }} />
                <span>Slot: {doctor.slotDurationMin || 30} mins</span>
              </div>
            </div>
          </div>

          <div
            style={{
              padding: "1.25rem",
              background: "var(--bg-surface-subtle)",
              borderRadius: "var(--radius-md)",
              textAlign: "right",
              minWidth: "160px",
            }}
          >
            <div style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
              Consultation Fee
            </div>
            <div style={{ fontSize: "1.75rem", fontWeight: 800, color: "var(--text-main)" }}>
              ₹{doctor.consultationFee}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--primary-600)", fontWeight: 600 }}>
              Includes 7-day follow-up
            </div>
          </div>
        </div>

        {/* Live Slot Picker Section */}
        <div className="card" style={{ padding: "2rem" }}>
          <div style={{ marginBottom: "1.5rem" }}>
            <h2
              style={{
                fontSize: "1.375rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "0.25rem",
              }}
            >
              Select Live Appointment Slot
            </h2>
            <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              Choose an available date and time window. Conflict-free 5-minute hold guarantees
              instant booking lock.
            </p>
          </div>

          {/* Date Scroller */}
          <div
            style={{
              display: "flex",
              gap: "0.75rem",
              overflowX: "auto",
              paddingBottom: "1rem",
              marginBottom: "2rem",
            }}
          >
            {nextDates.map((d) => {
              const isSelected = selectedDate === d.iso;
              return (
                <button
                  key={d.iso}
                  onClick={() => {
                    setSelectedDate(d.iso);
                    setSelectedSlot(null);
                  }}
                  style={{
                    flexShrink: 0,
                    width: "78px",
                    padding: "0.75rem 0.5rem",
                    borderRadius: "var(--radius-md)",
                    border: isSelected
                      ? "2px solid var(--primary-600)"
                      : "1px solid var(--border-light)",
                    background: isSelected ? "var(--primary-50)" : "var(--bg-surface)",
                    color: isSelected ? "var(--primary-800)" : "var(--text-main)",
                    textAlign: "center",
                    cursor: "pointer",
                    transition: "all 0.2s",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase" }}>
                    {d.dayName}
                  </div>
                  <div style={{ fontSize: "1.375rem", fontWeight: 800 }}>{d.dayNumber}</div>
                  <div style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>{d.month}</div>
                </button>
              );
            })}
          </div>

          {/* Available Slots Grid */}
          {isLoadingSlots ? (
            <div style={{ padding: "2rem 0", textAlign: "center" }}>
              <div className="skeleton" style={{ height: "120px", borderRadius: "10px" }} />
            </div>
          ) : slots.length === 0 ? (
            <div style={{ padding: "2.5rem 0", textAlign: "center", color: "var(--text-muted)" }}>
              <Calendar size={36} style={{ margin: "0 auto 0.75rem auto" }} />
              <div>
                No OPD consultation slots scheduled for this date. Please pick another date.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
              {/* Morning Sessions */}
              <div>
                <h3
                  style={{
                    fontSize: "0.9375rem",
                    fontWeight: 700,
                    color: "var(--text-main)",
                    marginBottom: "0.75rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <Clock size={16} style={{ color: "var(--primary-600)" }} />
                  Morning Sessions (09:00 AM – 01:00 PM)
                </h3>
                {morningSlots.length === 0 ? (
                  <p style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                    No morning slots available
                  </p>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
                      gap: "0.75rem",
                    }}
                  >
                    {morningSlots.map((s, idx) => {
                      const isChosen = selectedSlot === s.startAt;
                      return (
                        <button
                          key={idx}
                          disabled={!s.available}
                          onClick={() => setSelectedSlot(s.startAt)}
                          style={{
                            padding: "0.65rem 0.5rem",
                            borderRadius: "var(--radius-md)",
                            border: isChosen
                              ? "2px solid var(--primary-600)"
                              : "1px solid var(--border-light)",
                            background: isChosen
                              ? "var(--primary-600)"
                              : s.available
                                ? "var(--bg-surface)"
                                : "var(--bg-surface-subtle)",
                            color: isChosen
                              ? "#ffffff"
                              : s.available
                                ? "var(--text-main)"
                                : "var(--text-muted)",
                            fontWeight: 600,
                            fontSize: "0.875rem",
                            cursor: s.available ? "pointer" : "not-allowed",
                            opacity: s.available ? 1 : 0.45,
                            transition: "all 0.15s",
                          }}
                        >
                          {formatSlotTime(s.startAt)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Afternoon & Evening Sessions */}
              <div>
                <h3
                  style={{
                    fontSize: "0.9375rem",
                    fontWeight: 700,
                    color: "var(--text-main)",
                    marginBottom: "0.75rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <Clock size={16} style={{ color: "var(--primary-600)" }} />
                  Afternoon & Evening Sessions (02:00 PM – 06:00 PM)
                </h3>
                {afternoonSlots.length === 0 ? (
                  <p style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                    No afternoon slots available
                  </p>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
                      gap: "0.75rem",
                    }}
                  >
                    {afternoonSlots.map((s, idx) => {
                      const isChosen = selectedSlot === s.startAt;
                      return (
                        <button
                          key={idx}
                          disabled={!s.available}
                          onClick={() => setSelectedSlot(s.startAt)}
                          style={{
                            padding: "0.65rem 0.5rem",
                            borderRadius: "var(--radius-md)",
                            border: isChosen
                              ? "2px solid var(--primary-600)"
                              : "1px solid var(--border-light)",
                            background: isChosen
                              ? "var(--primary-600)"
                              : s.available
                                ? "var(--bg-surface)"
                                : "var(--bg-surface-subtle)",
                            color: isChosen
                              ? "#ffffff"
                              : s.available
                                ? "var(--text-main)"
                                : "var(--text-muted)",
                            fontWeight: 600,
                            fontSize: "0.875rem",
                            cursor: s.available ? "pointer" : "not-allowed",
                            opacity: s.available ? 1 : 0.45,
                            transition: "all 0.15s",
                          }}
                        >
                          {formatSlotTime(s.startAt)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div
            style={{
              marginTop: "2.5rem",
              paddingTop: "1.5rem",
              borderTop: "1px solid var(--border-light)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "1rem",
            }}
          >
            <div>
              {selectedSlot ? (
                <div
                  style={{ fontSize: "0.9375rem", color: "var(--primary-700)", fontWeight: 700 }}
                >
                  Selected:{" "}
                  {new Date(selectedSlot).toLocaleDateString("en-IN", { dateStyle: "medium" })} at{" "}
                  {formatSlotTime(selectedSlot)}
                </div>
              ) : (
                <div style={{ fontSize: "0.875rem", color: "var(--text-muted)" }}>
                  Please select an available time slot above to proceed.
                </div>
              )}
            </div>

            <button
              onClick={handleProceedBooking}
              disabled={!selectedSlot}
              className="btn btn-primary btn-lg"
            >
              <span>Continue to Booking</span>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

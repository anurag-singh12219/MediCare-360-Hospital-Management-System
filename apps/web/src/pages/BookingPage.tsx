import React, { useState, useEffect } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import confetti from "canvas-confetti";
import { apiClient } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";
import {
  Clock,
  ShieldCheck,
  CreditCard,
  Building,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Download,
  AlertCircle,
} from "lucide-react";

interface DoctorBookingInfo {
  id: string;
  specialization: string;
  consultationFee: number;
  user?: {
    fullName: string;
  };
}

interface AppointmentBookingInfo {
  id: string;
  startAt: string;
  endAt?: string;
  status: string;
}

export const BookingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const doctorId = searchParams.get("doctorId");
  const slotIso = searchParams.get("slot");
  const appointmentType = searchParams.get("type") || "CONSULT";

  const [step, setStep] = useState<"REVIEW" | "PAYMENT" | "CONFIRMED">("REVIEW");
  const [doctor, setDoctor] = useState<DoctorBookingInfo | null>(null);
  const [appointment, setAppointment] = useState<AppointmentBookingInfo | null>(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(300); // 5 minutes
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const [isPaying, setIsPaying] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COUNTER">("RAZORPAY");

  // Fetch doctor info
  useEffect(() => {
    if (!doctorId) return;
    const fetchDoc = async () => {
      try {
        const res = await apiClient.get(`/doctors/${doctorId}`);
        if (res.data?.success) {
          setDoctor(res.data.data.doctor);
        }
      } catch (err) {
        console.error("Failed to load doctor", err);
      }
    };
    void fetchDoc();
  }, [doctorId]);

  // Countdown timer when appointment is held
  useEffect(() => {
    if (step !== "PAYMENT" || holdSecondsLeft <= 0) return;

    const timer = setInterval(() => {
      setHoldSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [step, holdSecondsLeft]);

  // Handle slot reservation hold
  const handleHoldSlot = async () => {
    if (!isAuthenticated) {
      navigate("/login", {
        state: { from: { pathname: window.location.pathname + window.location.search } },
      });
      return;
    }

    if (!doctorId || !slotIso) return;
    setIsHolding(true);
    setConflictError(null);

    try {
      const res = await apiClient.post("/appointments/hold", {
        doctorId,
        startAt: slotIso,
        type: appointmentType,
      });

      if (res.data?.success) {
        setAppointment(res.data.data.appointment);
        setHoldSecondsLeft(300);
        setStep("PAYMENT");
      }
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { status?: number; data?: { error?: { message?: string } } };
      };
      if (axiosErr.response?.status === 409) {
        setConflictError(
          "This appointment slot has just been reserved or booked by another patient. Please choose an alternative slot."
        );
      } else {
        setConflictError(
          axiosErr.response?.data?.error?.message || "Failed to reserve slot. Please try again."
        );
      }
    } finally {
      setIsHolding(false);
    }
  };

  // Simulate / Complete Payment
  const handleCompletePayment = async () => {
    if (!appointment) return;
    setIsPaying(true);

    try {
      if (paymentMethod === "RAZORPAY") {
        // Step 1: Create Razorpay Order
        const orderRes = await apiClient.post("/payments/create-order", {
          appointmentId: appointment.id,
        });

        if (orderRes.data?.success) {
          const { orderId, keyId, amount, currency } = orderRes.data.data;

          const submitVerification = async (paymentId: string, signature: string) => {
            const verifyRes = await apiClient.post("/payments/verify", {
              appointmentId: appointment.id,
              razorpayOrderId: orderId,
              razorpayPaymentId: paymentId,
              razorpaySignature: signature,
            });

            if (verifyRes.data?.success) {
              setAppointment(verifyRes.data.data.appointment);
              setStep("CONFIRMED");
              triggerConfetti();
            }
          };

          type RazorpayWindow = Window & {
            Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
          };
          const RazorpayCtor =
            typeof window !== "undefined" ? (window as RazorpayWindow).Razorpay : undefined;
          if (RazorpayCtor) {
            const rzp = new RazorpayCtor({
              key: keyId,
              amount,
              currency,
              order_id: orderId,
              name: "MediCare 360",
              description: "Appointment Consultation Fee",
              handler: async (response: {
                razorpay_payment_id: string;
                razorpay_order_id: string;
                razorpay_signature: string;
              }) => {
                try {
                  await submitVerification(
                    response.razorpay_payment_id,
                    response.razorpay_signature
                  );
                } catch (verifyErr: unknown) {
                  const axiosErr = verifyErr as {
                    response?: { data?: { error?: { message?: string } } };
                  };
                  alert(axiosErr.response?.data?.error?.message || "Payment verification failed.");
                }
              },
              modal: {
                ondismiss: () => {
                  setIsPaying(false);
                },
              },
            });
            rzp.open();
            return;
          } else {
            // Test mode / fallback mock verification
            const mockPaymentId = `pay_mock_${Date.now()}`;
            const mockSignature = `sig_mock_${Date.now()}`;
            await submitVerification(mockPaymentId, mockSignature);
          }
        }
      } else {
        // Pay at counter / confirm walk-in
        const counterRes = await apiClient.post(`/appointments/${appointment.id}/counter`);
        if (counterRes.data?.success) {
          if (counterRes.data.data?.appointment) {
            setAppointment(counterRes.data.data.appointment);
          }
          setStep("CONFIRMED");
          triggerConfetti();
        }
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(
        axiosErr.response?.data?.error?.message || "Payment verification failed. Please try again."
      );
    } finally {
      setIsPaying(false);
    }
  };

  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
      });
    } catch {
      // Ignore if confetti not supported
    }
  };

  const downloadCalendarIcs = () => {
    if (!appointment || !doctor) return;
    const start = new Date(appointment.startAt);
    const end = new Date(appointment.endAt || start.getTime() + 30 * 60 * 1000);

    const formatDateForIcs = (date: Date) => date.toISOString().replace(/-|:|\.\d+/g, "");

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//MediCare 360//Hospital Appointments//EN",
      "BEGIN:VEVENT",
      `UID:${appointment.id}@medicare360.com`,
      `DTSTAMP:${formatDateForIcs(new Date())}`,
      `DTSTART:${formatDateForIcs(start)}`,
      `DTEND:${formatDateForIcs(end)}`,
      `SUMMARY:MediCare 360 OPD Consultation with Dr. ${doctor.user?.fullName || "Specialist"}`,
      `DESCRIPTION:Consultation at MediCare 360 Super Specialty Hospital. Token & OPD queue available on patient portal.`,
      `LOCATION:MediCare 360 Hospital, Sector 44, Gurugram`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `MediCare360_Appointment_${appointment.id.substring(0, 8)}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  if (!doctorId || !slotIso) {
    return (
      <div className="container" style={{ padding: "4rem 1.25rem", textAlign: "center" }}>
        <AlertCircle
          size={48}
          style={{ color: "var(--status-danger-text)", margin: "0 auto 1rem auto" }}
        />
        <h2>Missing Appointment Slot Details</h2>
        <p style={{ color: "var(--text-secondary)", marginTop: "0.5rem" }}>
          Please browse our doctors and choose an available consultation slot.
        </p>
        <Link to="/doctors" className="btn btn-primary" style={{ marginTop: "1.5rem" }}>
          Browse Doctors
        </Link>
      </div>
    );
  }

  const slotDate = new Date(slotIso);
  const formattedTime = slotDate.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  const formattedDate = slotDate.toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container" style={{ maxWidth: "800px" }}>
        {/* Wizard Stepper Header */}
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2.5rem" }}>
          {[
            { label: "1. Review Slot", active: step === "REVIEW", done: step !== "REVIEW" },
            { label: "2. Secure Payment", active: step === "PAYMENT", done: step === "CONFIRMED" },
            { label: "3. Confirmation", active: step === "CONFIRMED", done: false },
          ].map((s, idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                color: s.active
                  ? "var(--primary-600)"
                  : s.done
                    ? "var(--status-success-text)"
                    : "var(--text-muted)",
                fontWeight: 700,
                fontSize: "0.9375rem",
              }}
            >
              <div
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "50%",
                  background: s.active
                    ? "var(--primary-600)"
                    : s.done
                      ? "var(--primary-100)"
                      : "var(--border-light)",
                  color: s.active ? "#ffffff" : s.done ? "var(--primary-700)" : "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.8125rem",
                }}
              >
                {s.done ? "✓" : idx + 1}
              </div>
              <span>{s.label}</span>
            </div>
          ))}
        </div>

        {/* 409 Conflict Error Banner */}
        {conflictError && (
          <div
            style={{
              padding: "1.25rem",
              background: "var(--status-danger-bg)",
              color: "var(--status-danger-text)",
              borderRadius: "var(--radius-lg)",
              marginBottom: "1.5rem",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              display: "flex",
              alignItems: "flex-start",
              gap: "0.75rem",
            }}
          >
            <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: "0.15rem" }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: "1rem", marginBottom: "0.25rem" }}>
                Slot Reservation Conflict
              </div>
              <p style={{ fontSize: "0.875rem", lineHeight: 1.5, marginBottom: "0.75rem" }}>
                {conflictError}
              </p>
              <Link to={`/doctors/${doctorId}`} className="btn btn-secondary btn-sm">
                Refresh Available Slots
              </Link>
            </div>
          </div>
        )}

        {/* STEP 1: REVIEW SLOT */}
        {step === "REVIEW" && (
          <div className="card" style={{ padding: "2rem" }}>
            <h1
              style={{
                fontSize: "1.5rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "1.5rem",
              }}
            >
              Confirm Appointment Details
            </h1>

            <div
              style={{
                padding: "1.25rem",
                background: "var(--bg-surface-subtle)",
                borderRadius: "var(--radius-md)",
                marginBottom: "1.5rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Consulting Physician:</span>
                <span style={{ fontWeight: 700, color: "var(--text-main)" }}>
                  {doctor?.user?.fullName || "Senior Specialist"}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Specialty:</span>
                <span style={{ fontWeight: 600 }}>{doctor?.specialization}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Appointment Date:</span>
                <span style={{ fontWeight: 600 }}>{formattedDate}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Time Window:</span>
                <span style={{ fontWeight: 700, color: "var(--primary-700)" }}>
                  {formattedTime} (IST)
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Hospital Fee:</span>
                <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--text-main)" }}>
                  ₹{doctor?.consultationFee || 800}
                </span>
              </div>
            </div>

            <div
              style={{
                marginBottom: "2rem",
                fontSize: "0.875rem",
                color: "var(--text-secondary)",
                lineHeight: 1.5,
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  alignItems: "center",
                  fontWeight: 600,
                  color: "var(--primary-700)",
                  marginBottom: "0.35rem",
                }}
              >
                <ShieldCheck size={16} /> 5-Minute Hold Protection Guarantee
              </div>
              Clicking below places an exclusive 5-minute lock on this slot in the hospital booking
              mesh, preventing any simultaneous booking conflicts.
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Link to={`/doctors/${doctorId}`} className="btn btn-secondary">
                Change Slot
              </Link>
              <button
                onClick={handleHoldSlot}
                disabled={isHolding}
                className="btn btn-primary btn-lg"
              >
                <span>{isHolding ? "Locking Slot..." : "Lock Slot & Proceed to Pay"}</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PAYMENT & 5-MIN COUNTDOWN */}
        {step === "PAYMENT" && (
          <div className="card" style={{ padding: "2rem" }}>
            {/* Live Hold Timer Strip */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0.85rem 1.25rem",
                borderRadius: "var(--radius-md)",
                background: holdSecondsLeft > 60 ? "var(--primary-50)" : "var(--status-danger-bg)",
                color: holdSecondsLeft > 60 ? "var(--primary-800)" : "var(--status-danger-text)",
                marginBottom: "2rem",
                fontWeight: 700,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Clock size={18} />
                <span>Slot Reserved for You</span>
              </div>
              <div style={{ fontSize: "1.25rem", fontFamily: "monospace" }}>
                {formatTimer(holdSecondsLeft)}
              </div>
            </div>

            {holdSecondsLeft === 0 ? (
              <div style={{ textAlign: "center", padding: "2rem 0" }}>
                <AlertCircle
                  size={40}
                  style={{ color: "var(--status-danger-text)", margin: "0 auto 1rem auto" }}
                />
                <h3>Your 5-minute hold has expired.</h3>
                <p
                  style={{
                    color: "var(--text-secondary)",
                    marginTop: "0.5rem",
                    marginBottom: "1.5rem",
                  }}
                >
                  The slot reservation was automatically released. Please choose your slot again.
                </p>
                <Link to={`/doctors/${doctorId}`} className="btn btn-primary">
                  Re-select Slot
                </Link>
              </div>
            ) : (
              <>
                <h2 style={{ fontSize: "1.375rem", fontWeight: 800, marginBottom: "1.25rem" }}>
                  Select Payment Option
                </h2>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "1rem",
                    marginBottom: "2rem",
                  }}
                >
                  {/* Option 1: Razorpay Online */}
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "1rem",
                      padding: "1.25rem",
                      borderRadius: "var(--radius-md)",
                      border:
                        paymentMethod === "RAZORPAY"
                          ? "2px solid var(--primary-600)"
                          : "1px solid var(--border-light)",
                      background:
                        paymentMethod === "RAZORPAY" ? "var(--primary-50)" : "var(--bg-surface)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "RAZORPAY"}
                      onChange={() => setPaymentMethod("RAZORPAY")}
                    />
                    <CreditCard size={24} style={{ color: "var(--primary-600)" }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, color: "var(--text-main)" }}>
                        Online Instant Payment (Razorpay)
                      </div>
                      <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                        Pay via UPI, Credit/Debit Card, or NetBanking. Instant automated
                        confirmation.
                      </div>
                    </div>
                    <span className="badge badge-success">Recommended</span>
                  </label>

                  {/* Option 2: Pay at Counter */}
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "1rem",
                      padding: "1.25rem",
                      borderRadius: "var(--radius-md)",
                      border:
                        paymentMethod === "COUNTER"
                          ? "2px solid var(--primary-600)"
                          : "1px solid var(--border-light)",
                      background:
                        paymentMethod === "COUNTER" ? "var(--primary-50)" : "var(--bg-surface)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "COUNTER"}
                      onChange={() => setPaymentMethod("COUNTER")}
                    />
                    <Building size={24} style={{ color: "var(--text-secondary)" }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, color: "var(--text-main)" }}>
                        Pay at Hospital Counter (Cash/Card)
                      </div>
                      <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                        Settle your bill directly with hospital reception upon physical arrival.
                      </div>
                    </div>
                  </label>
                </div>

                <div
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
                >
                  <div>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                      Total Payable:
                    </span>
                    <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--text-main)" }}>
                      ₹{doctor?.consultationFee || 800}
                    </div>
                  </div>
                  <button
                    onClick={handleCompletePayment}
                    disabled={isPaying}
                    className="btn btn-primary btn-lg"
                  >
                    <span>{isPaying ? "Processing..." : "Complete Booking"}</span>
                    <ArrowRight size={18} />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 3: CONFIRMATION & CELEBRATION */}
        {step === "CONFIRMED" && (
          <div className="card" style={{ padding: "2.5rem 2rem", textAlign: "center" }}>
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
                margin: "0 auto 1.25rem auto",
              }}
            >
              <CheckCircle2 size={36} />
            </div>

            <h1
              style={{
                fontSize: "1.75rem",
                fontWeight: 800,
                color: "var(--text-main)",
                marginBottom: "0.5rem",
              }}
            >
              Appointment Confirmed!
            </h1>
            <p
              style={{
                color: "var(--text-secondary)",
                marginBottom: "2rem",
                fontSize: "0.9375rem",
              }}
            >
              Your consultation has been reserved in the hospital OPD scheduling system. A
              confirmation email and SMS have been dispatched.
            </p>

            <div
              style={{
                background: "var(--bg-surface-subtle)",
                borderRadius: "var(--radius-lg)",
                padding: "1.5rem",
                textAlign: "left",
                marginBottom: "2rem",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1rem",
              }}
            >
              <div>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Booking Reference:
                </span>
                <div style={{ fontWeight: 700, fontFamily: "monospace" }}>
                  {appointment?.id?.substring(0, 10).toUpperCase() || "MED-360-OK"}
                </div>
              </div>
              <div>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Doctor:</span>
                <div style={{ fontWeight: 700 }}>
                  {doctor?.user?.fullName || "Senior Specialist"}
                </div>
              </div>
              <div>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Scheduled Time:
                </span>
                <div style={{ fontWeight: 700 }}>
                  {formattedDate} at {formattedTime}
                </div>
              </div>
              <div>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Chamber:</span>
                <div style={{ fontWeight: 700 }}>OPD Block A, Room #302</div>
              </div>
            </div>

            <div
              style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}
            >
              <button onClick={downloadCalendarIcs} className="btn btn-secondary">
                <Download size={16} />
                <span>Add to Calendar (.ics)</span>
              </button>

              <Link to={`/portal/queue`} className="btn btn-primary">
                <span>View Live OPD Queue</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

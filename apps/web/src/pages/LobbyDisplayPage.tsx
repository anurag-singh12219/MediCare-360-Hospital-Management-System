import React, { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { apiClient } from "../api/client.js";
import { useSocket } from "../context/SocketContext.js";
import { Volume2, VolumeX, Activity, Sparkles } from "lucide-react";

interface DoctorQueueItem {
  doctorId: string;
  doctorName: string;
  specialization: string;
  currentServingToken: number | null;
  servingStatus: string | null;
  nextTokens: number[];
  totalWaiting: number;
}

interface DepartmentQueueBoard {
  department: {
    id: string;
    name: string;
    slug: string;
  };
  date: string;
  doctors: DoctorQueueItem[];
}

export const LobbyDisplayPage: React.FC = () => {
  const { departmentId } = useParams<{ departmentId?: string }>();
  const activeDept = departmentId || "general-medicine";

  const { socket, isConnected } = useSocket();

  const [boardData, setBoardData] = useState<DepartmentQueueBoard | null>(null);
  const [departments, setDepartments] = useState<
    Array<{ _id: string; name: string; slug: string }>
  >([]);
  const [selectedDeptSlug, setSelectedDeptSlug] = useState(activeDept);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lastAnnouncedToken, setLastAnnouncedToken] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString("en-IN"));

  // Real-time clock tick
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString("en-IN"));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch departments list
  useEffect(() => {
    const fetchDepts = async () => {
      try {
        const res = await apiClient.get("/departments");
        if (res.data?.success) {
          setDepartments(res.data.data.departments || []);
        }
      } catch (err) {
        console.error("Failed to load departments", err);
      }
    };
    void fetchDepts();
  }, []);

  // Fetch department queue board
  const fetchBoard = useCallback(async (slug: string) => {
    try {
      const res = await apiClient.get(`/queue/department/${slug}`);
      if (res.data?.success) {
        setBoardData(res.data.data);
      }
    } catch {
      // Fallback board state for demo display
      setBoardData({
        department: { id: "opd", name: "General OPD & Medicine", slug },
        date: new Date().toISOString().split("T")[0]!,
        doctors: [
          {
            doctorId: "doc-1",
            doctorName: "Dr. Aarti Deshmukh",
            specialization: "General Physician",
            currentServingToken: 104,
            servingStatus: "IN_CONSULT",
            nextTokens: [105, 106, 107, 108],
            totalWaiting: 4,
          },
          {
            doctorId: "doc-2",
            doctorName: "Dr. Vikram Joshi",
            specialization: "Cardiology Specialist",
            currentServingToken: 202,
            servingStatus: "CALLED",
            nextTokens: [203, 204],
            totalWaiting: 2,
          },
        ],
      });
    }
  }, []);

  useEffect(() => {
    void fetchBoard(selectedDeptSlug);
  }, [selectedDeptSlug, fetchBoard]);

  // Audio cue function
  const playChime = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const ctx = new (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      )();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880.0, ctx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // AudioContext policy
    }
  }, [soundEnabled]);

  // Socket updates
  useEffect(() => {
    if (!socket) return;

    const handleQueueEvent = (payload: { tokenNumber?: number }) => {
      void fetchBoard(selectedDeptSlug);
      if (payload?.tokenNumber && payload.tokenNumber !== lastAnnouncedToken) {
        setLastAnnouncedToken(payload.tokenNumber);
        playChime();
      }
    };

    socket.on("queue.called", handleQueueEvent);
    socket.on("queue.checked_in", () => void fetchBoard(selectedDeptSlug));
    socket.on("queue.finished", () => void fetchBoard(selectedDeptSlug));

    return () => {
      socket.off("queue.called", handleQueueEvent);
      socket.off("queue.checked_in");
      socket.off("queue.finished");
    };
  }, [socket, selectedDeptSlug, lastAnnouncedToken, playChime, fetchBoard]);

  return (
    <div
      style={{
        background: "#090d16",
        color: "#f8fafc",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      {/* Top TV Header Bar */}
      <header
        style={{
          background: "linear-gradient(90deg, #064e3b 0%, #047857 50%, #065f46 100%)",
          padding: "1rem 2rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "2px solid #059669",
          boxShadow: "0 4px 20px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "12px",
              background: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#059669",
              boxShadow: "0 2px 10px rgba(0,0,0,0.2)",
            }}
          >
            <Activity size={30} />
          </div>
          <div>
            <span
              style={{
                fontSize: "1.5rem",
                fontWeight: 900,
                letterSpacing: "-0.02em",
                color: "#ffffff",
              }}
            >
              MediCare 360
            </span>
            <span
              style={{
                display: "block",
                fontSize: "0.75rem",
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "#6ee7b7",
              }}
            >
              Live OPD Waiting Hall Monitor
            </span>
          </div>
        </div>

        {/* Center: Department Switcher */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <select
            value={selectedDeptSlug}
            onChange={(e) => setSelectedDeptSlug(e.target.value)}
            style={{
              background: "rgba(0, 0, 0, 0.35)",
              color: "#ffffff",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              padding: "0.45rem 1rem",
              borderRadius: "8px",
              fontSize: "0.9375rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <option value="general-medicine">General Medicine & OPD</option>
            <option value="cardiology">Cardiology</option>
            <option value="orthopedics">Orthopedics</option>
            <option value="pediatrics">Pediatrics</option>
            {departments.map((d) => (
              <option key={d._id} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>

          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            style={{
              background: soundEnabled ? "#059669" : "rgba(255, 255, 255, 0.15)",
              color: "#ffffff",
              border: "none",
              padding: "0.45rem 0.85rem",
              borderRadius: "8px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.35rem",
              fontSize: "0.8125rem",
              fontWeight: 600,
            }}
            title="Toggle Audio Chime On Token Call"
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{soundEnabled ? "Chime ON" : "Chime Muted"}</span>
          </button>
        </div>

        {/* Right Time & Status */}
        <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", textAlign: "right" }}>
          <div>
            <div style={{ fontSize: "1.375rem", fontWeight: 800, letterSpacing: "0.05em" }}>
              {currentTime}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.35rem",
                justifyContent: "flex-end",
                fontSize: "0.75rem",
                color: "#6ee7b7",
              }}
            >
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: isConnected ? "#34d399" : "#f59e0b",
                  display: "inline-block",
                }}
              />
              <span>{isConnected ? "LIVE SYNC ACTIVE" : "CONNECTING..."}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Big-Screen Grid */}
      <main
        style={{ flex: 1, padding: "2rem", display: "flex", flexDirection: "column", gap: "2rem" }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))",
            gap: "2rem",
          }}
        >
          {boardData?.doctors.map((doc, idx) => {
            const hasServing = doc.currentServingToken !== null;
            return (
              <div
                key={doc.doctorId || idx}
                style={{
                  background: "linear-gradient(145deg, #131d2e 0%, #0d1522 100%)",
                  borderRadius: "24px",
                  border: hasServing ? "2px solid #059669" : "1px solid rgba(255, 255, 255, 0.1)",
                  padding: "2rem",
                  boxShadow: hasServing ? "0 0 35px rgba(5, 150, 105, 0.25)" : "none",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                {/* Doctor Room Header */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: "1.5rem",
                  }}
                >
                  <div>
                    <span
                      style={{
                        background: "rgba(5, 150, 105, 0.2)",
                        color: "#34d399",
                        fontSize: "0.8125rem",
                        fontWeight: 800,
                        padding: "0.3rem 0.75rem",
                        borderRadius: "8px",
                        letterSpacing: "0.05em",
                      }}
                    >
                      OPD ROOM #{301 + (idx % 8)}
                    </span>
                    <h2
                      style={{
                        fontSize: "1.625rem",
                        fontWeight: 800,
                        margin: "0.6rem 0 0.2rem 0",
                        color: "#ffffff",
                      }}
                    >
                      {doc.doctorName}
                    </h2>
                    <p style={{ margin: 0, color: "#94a3b8", fontSize: "0.9375rem" }}>
                      {doc.specialization}
                    </p>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <span style={{ fontSize: "0.8125rem", color: "#94a3b8", display: "block" }}>
                      WAITING
                    </span>
                    <span style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fbbf24" }}>
                      {doc.totalWaiting}
                    </span>
                  </div>
                </div>

                {/* Primary NOW SERVING Display Tile */}
                <div
                  style={{
                    background: hasServing
                      ? "linear-gradient(135deg, rgba(5, 150, 105, 0.25) 0%, rgba(6, 78, 59, 0.35) 100%)"
                      : "rgba(255, 255, 255, 0.03)",
                    border: hasServing
                      ? "2px solid #10b981"
                      : "1px dashed rgba(255, 255, 255, 0.15)",
                    borderRadius: "18px",
                    padding: "2rem 1.5rem",
                    textAlign: "center",
                    marginBottom: "1.75rem",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.875rem",
                      fontWeight: 800,
                      letterSpacing: "0.15em",
                      textTransform: "uppercase",
                      color: hasServing ? "#34d399" : "#64748b",
                    }}
                  >
                    ● NOW SERVING
                  </span>

                  <div
                    style={{
                      fontSize: "5.5rem",
                      fontWeight: 900,
                      lineHeight: 1,
                      margin: "0.75rem 0",
                      color: hasServing ? "#ffffff" : "#475569",
                      textShadow: hasServing ? "0 0 40px rgba(52, 211, 153, 0.6)" : "none",
                      letterSpacing: "-0.04em",
                    }}
                  >
                    {hasServing ? `#${doc.currentServingToken}` : "---"}
                  </div>

                  <span
                    style={{
                      fontSize: "0.875rem",
                      fontWeight: 700,
                      color: hasServing ? "#a7f3d0" : "#64748b",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {hasServing
                      ? `Please proceed to OPD Room #${301 + (idx % 8)}`
                      : "Next patient will be called shortly"}
                  </span>
                </div>

                {/* NEXT IN LINE Tokens Strip */}
                <div>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: "#94a3b8",
                      display: "block",
                      marginBottom: "0.6rem",
                    }}
                  >
                    NEXT IN LINE:
                  </span>
                  <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                    {doc.nextTokens.length === 0 ? (
                      <span style={{ fontSize: "0.875rem", color: "#64748b" }}>
                        Queue is currently clear
                      </span>
                    ) : (
                      doc.nextTokens.map((tok, i) => (
                        <div
                          key={i}
                          style={{
                            background: "rgba(255, 255, 255, 0.08)",
                            border: "1px solid rgba(255, 255, 255, 0.15)",
                            borderRadius: "10px",
                            padding: "0.45rem 0.9rem",
                            fontSize: "1.125rem",
                            fontWeight: 800,
                            color: "#f8fafc",
                          }}
                        >
                          #{tok}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Bottom Ticker Strip */}
      <footer
        style={{
          background: "#05131e",
          borderTop: "1px solid rgba(255, 255, 255, 0.1)",
          padding: "0.75rem 2rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: "0.875rem",
          color: "#94a3b8",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Sparkles size={16} style={{ color: "#34d399" }} />
          <span>
            Please keep your token receipt ready. You can track your real-time ETA on your phone at
            medicare360.local/queue.
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <Link to="/" style={{ color: "#64748b", textDecoration: "none" }}>
            Exit Kiosk Mode
          </Link>
        </div>
      </footer>
    </div>
  );
};

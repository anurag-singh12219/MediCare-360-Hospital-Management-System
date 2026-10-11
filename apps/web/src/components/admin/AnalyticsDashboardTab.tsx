import React, { useState, useEffect, useCallback } from "react";
import { apiClient } from "../../api/client.js";
import {
  TrendingUp,
  DollarSign,
  CalendarCheck,
  Clock,
  AlertTriangle,
  Download,
  RefreshCw,
  PhoneCall,
  Flame,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";
import type {
  AnalyticsOverview,
  RevenueTrendItem,
  DepartmentRevenueItem,
  StatusDistributionItem,
  PeakHourHeatmapCell,
  DoctorUtilisationItem,
  NoShowAtRiskItem,
} from "@medicare360/shared";

const STATUS_COLORS: Record<string, string> = {
  COMPLETED: "#059669",
  BOOKED: "#3b82f6",
  CANCELLED: "#ef4444",
  NO_SHOW: "#f59e0b",
  HELD: "#9ca3af",
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const AnalyticsDashboardTab: React.FC = () => {
  const [rangePreset, setRangePreset] = useState<"7d" | "30d" | "90d">("30d");
  const [isLoading, setIsLoading] = useState(false);

  // Analytics states
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [revenueTrends, setRevenueTrends] = useState<RevenueTrendItem[]>([]);
  const [deptRevenue, setDeptRevenue] = useState<DepartmentRevenueItem[]>([]);
  const [statusDist, setStatusDist] = useState<StatusDistributionItem[]>([]);
  const [heatmapCells, setHeatmapCells] = useState<PeakHourHeatmapCell[]>([]);
  const [doctorUtil, setDoctorUtil] = useState<DoctorUtilisationItem[]>([]);
  const [atRiskList, setAtRiskList] = useState<NoShowAtRiskItem[]>([]);

  // Compute dates based on range preset
  const getDateRange = useCallback(() => {
    const end = new Date();
    const start = new Date();
    const days = rangePreset === "7d" ? 7 : rangePreset === "90d" ? 90 : 30;
    start.setDate(start.getDate() - days);

    return {
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    };
  }, [rangePreset]);

  const fetchAllAnalytics = useCallback(async () => {
    setIsLoading(true);
    try {
      const { startDate, endDate } = getDateRange();
      const params = { startDate, endDate };

      const [overviewRes, trendsRes, deptRes, statusRes, heatmapRes, utilRes, atRiskRes] =
        await Promise.all([
          apiClient.get("/analytics/overview", { params }),
          apiClient.get("/analytics/revenue-trends", { params }),
          apiClient.get("/analytics/department-revenue", { params }),
          apiClient.get("/analytics/status-distribution", { params }),
          apiClient.get("/analytics/peak-hours", { params }),
          apiClient.get("/analytics/doctor-utilisation", { params }),
          apiClient.get("/analytics/no-show-risk"),
        ]);

      if (overviewRes.data?.success) setOverview(overviewRes.data.data);
      if (Array.isArray(trendsRes.data?.data)) setRevenueTrends(trendsRes.data.data);
      if (Array.isArray(deptRes.data?.data)) setDeptRevenue(deptRes.data.data);
      if (Array.isArray(statusRes.data?.data)) setStatusDist(statusRes.data.data);
      if (Array.isArray(heatmapRes.data?.data)) setHeatmapCells(heatmapRes.data.data);
      if (Array.isArray(utilRes.data?.data)) setDoctorUtil(utilRes.data.data);
      if (Array.isArray(atRiskRes.data?.data)) setAtRiskList(atRiskRes.data.data);
    } catch (err: unknown) {
      console.error("Failed to load analytics data", err);
    } finally {
      setIsLoading(false);
    }
  }, [getDateRange]);

  useEffect(() => {
    fetchAllAnalytics();
  }, [fetchAllAnalytics]);

  const handleExportCsv = async (type: "appointments" | "revenue") => {
    try {
      const { startDate, endDate } = getDateRange();
      const res = await apiClient.get("/analytics/export", {
        params: { type, startDate, endDate },
        responseType: "blob",
      });

      const blob = new Blob([res.data], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `medicare360-${type}-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      alert("Failed to export CSV.");
    }
  };

  const safeHeatmap = Array.isArray(heatmapCells) ? heatmapCells : [];
  const maxHeatmapCount = Math.max(1, ...safeHeatmap.map((c) => c.appointmentCount || 0));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
      {/* Controls & Filter Bar */}
      <div
        className="card"
        style={{
          padding: "1.25rem 1.5rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--text-secondary)" }}>
            Time Window:
          </span>
          <div
            style={{
              display: "flex",
              background: "var(--bg-surface-subtle)",
              padding: "0.25rem",
              borderRadius: "8px",
              gap: "0.25rem",
            }}
          >
            {(["7d", "30d", "90d"] as const).map((preset) => (
              <button
                key={preset}
                onClick={() => setRangePreset(preset)}
                className={`btn ${rangePreset === preset ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "0.35rem 0.85rem", fontSize: "0.8rem" }}
              >
                {preset === "7d"
                  ? "Last 7 Days"
                  : preset === "30d"
                    ? "Last 30 Days"
                    : "Last 90 Days"}
              </button>
            ))}
          </div>
          <button
            onClick={fetchAllAnalytics}
            disabled={isLoading}
            className="btn btn-secondary"
            style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}
            title="Refresh analytics data"
          >
            <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {/* CSV Export Buttons */}
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <button
            onClick={() => handleExportCsv("revenue")}
            className="btn btn-secondary"
            style={{ padding: "0.45rem 0.9rem", fontSize: "0.8rem" }}
          >
            <Download size={14} />
            <span>Export Revenue CSV</span>
          </button>
          <button
            onClick={() => handleExportCsv("appointments")}
            className="btn btn-secondary"
            style={{ padding: "0.45rem 0.9rem", fontSize: "0.8rem" }}
          >
            <Download size={14} />
            <span>Export Appointments CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "1.25rem",
        }}
      >
        <div className="card" style={{ padding: "1.25rem" }}>
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}
          >
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                TOTAL REVENUE
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  marginTop: "0.35rem",
                  color: "#059669",
                }}
              >
                ₹{(overview?.totalRevenue || 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "rgba(5, 150, 105, 0.12)",
                color: "#059669",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <DollarSign size={20} />
            </div>
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
            Realized billing from completed consultations
          </div>
        </div>

        <div className="card" style={{ padding: "1.25rem" }}>
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}
          >
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                APPOINTMENTS
              </div>
              <div style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: "0.35rem" }}>
                {(overview?.totalAppointments || 0).toLocaleString()}
              </div>
            </div>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "rgba(59, 130, 246, 0.12)",
                color: "#3b82f6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CalendarCheck size={20} />
            </div>
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
            Completed: {overview?.completedAppointments || 0}
          </div>
        </div>

        <div className="card" style={{ padding: "1.25rem" }}>
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}
          >
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                COMPLETION RATE
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  marginTop: "0.35rem",
                  color: "#059669",
                }}
              >
                {overview?.completionRate || 0}%
              </div>
            </div>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "rgba(5, 150, 105, 0.12)",
                color: "#059669",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <TrendingUp size={20} />
            </div>
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
            Cancelled: {overview?.cancelledAppointments || 0}
          </div>
        </div>

        <div className="card" style={{ padding: "1.25rem" }}>
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}
          >
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                AVG WAIT TIME
              </div>
              <div style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: "0.35rem" }}>
                {overview?.avgWaitTimeMinutes || 0}m
              </div>
            </div>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "rgba(139, 92, 246, 0.12)",
                color: "#8b5cf6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Clock size={20} />
            </div>
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
            Consultation avg: {overview?.avgConsultationTimeMinutes || 0}m
          </div>
        </div>

        <div className="card" style={{ padding: "1.25rem" }}>
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}
          >
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                NO-SHOW RATE
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  marginTop: "0.35rem",
                  color: "#f59e0b",
                }}
              >
                {overview?.noShowRate || 0}%
              </div>
            </div>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "rgba(245, 158, 11, 0.12)",
                color: "#f59e0b",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AlertTriangle size={20} />
            </div>
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
            No-show cases: {overview?.noShowCount || 0}
          </div>
        </div>
      </div>

      {/* Row 2: Revenue Trend Chart & Status Donut */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
          gap: "1.5rem",
        }}
      >
        {/* Revenue Trend Area Chart */}
        <div className="card" style={{ padding: "1.5rem" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
            Revenue Trajectory (INR)
          </h2>
          <div style={{ height: "260px", width: "100%" }}>
            {revenueTrends.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrends}>
                  <defs>
                    <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(val: string) => val.slice(5)}
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(val: number) => `₹${val >= 1000 ? `${val / 1000}k` : val}`}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [
                      `₹${Number(val || 0).toLocaleString()}`,
                      "Revenue",
                    ]}
                    labelFormatter={(label) => `Date: ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revenueGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-secondary)",
                }}
              >
                No revenue records in this timeframe
              </div>
            )}
          </div>
        </div>

        {/* Appointment Status Donut */}
        <div className="card" style={{ padding: "1.5rem" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
            Appointment Status Breakdown
          </h2>
          <div style={{ height: "260px", width: "100%", display: "flex", alignItems: "center" }}>
            {statusDist.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDist}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {statusDist.map((entry) => (
                      <Cell
                        key={`cell-${entry.status}`}
                        fill={STATUS_COLORS[entry.status] || "#94a3b8"}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      `${String(val ?? 0)} (${statusDist.find((s) => s.status === name)?.percentage || 0}%)`,
                      String(name || ""),
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div
                style={{
                  width: "100%",
                  textAlign: "center",
                  color: "var(--text-secondary)",
                }}
              >
                No appointment status data
              </div>
            )}
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "1rem",
              flexWrap: "wrap",
              marginTop: "0.5rem",
              fontSize: "0.75rem",
            }}
          >
            {statusDist.map((item) => (
              <div
                key={item.status}
                style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}
              >
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "50%",
                    background: STATUS_COLORS[item.status] || "#94a3b8",
                  }}
                />
                <span style={{ fontWeight: 600 }}>{item.status}:</span>
                <span style={{ color: "var(--text-secondary)" }}>{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Peak-Hour Heatmap Matrix */}
      <div className="card" style={{ padding: "1.5rem" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
          }}
        >
          <div>
            <h2
              style={{
                fontSize: "1.1rem",
                fontWeight: 700,
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <Flame size={18} color="#f59e0b" />
              <span>OPD Peak-Hour Heatmap (Day of Week vs Hour)</span>
            </h2>
            <p
              style={{
                margin: "0.25rem 0 0 0",
                fontSize: "0.8rem",
                color: "var(--text-secondary)",
              }}
            >
              Appointment arrival distribution across days and operational hours
            </p>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              fontSize: "0.75rem",
              color: "var(--text-secondary)",
            }}
          >
            <span>Low</span>
            <div
              style={{
                width: "80px",
                height: "10px",
                borderRadius: "4px",
                background:
                  "linear-gradient(to right, rgba(5, 150, 105, 0.1), rgba(5, 150, 105, 0.9))",
              }}
            />
            <span>High Volume</span>
          </div>
        </div>

        {/* Heatmap Grid */}
        <div style={{ overflowX: "auto" }}>
          <div style={{ minWidth: "750px" }}>
            {/* Header: Hours 08 to 20 */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "50px repeat(13, 1fr)",
                gap: "4px",
                marginBottom: "4px",
              }}
            >
              <div />
              {Array.from({ length: 13 }, (_, i) => i + 8).map((hour) => (
                <div
                  key={`h-${hour}`}
                  style={{
                    textAlign: "center",
                    fontSize: "0.7rem",
                    color: "var(--text-secondary)",
                    fontWeight: 600,
                  }}
                >
                  {hour < 10 ? `0${hour}:00` : `${hour}:00`}
                </div>
              ))}
            </div>

            {/* Days rows */}
            {DAY_LABELS.map((dayName, dayIdx) => (
              <div
                key={`day-${dayName}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "50px repeat(13, 1fr)",
                  gap: "4px",
                  marginBottom: "4px",
                  alignItems: "center",
                }}
              >
                <div
                  style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-secondary)" }}
                >
                  {dayName}
                </div>
                {Array.from({ length: 13 }, (_, i) => i + 8).map((hour) => {
                  const cell = safeHeatmap.find(
                    (c) => c.dayOfWeek === dayIdx && c.hourOfDay === hour
                  );
                  const count = cell?.appointmentCount || 0;
                  const ratio = count / maxHeatmapCount;
                  const bgOpacity = count === 0 ? 0.05 : Math.max(0.2, ratio);

                  return (
                    <div
                      key={`c-${dayIdx}-${hour}`}
                      title={`${dayName} at ${hour}:00: ${count} appointments`}
                      style={{
                        height: "28px",
                        borderRadius: "6px",
                        background:
                          count === 0
                            ? "var(--bg-surface-subtle)"
                            : `rgba(5, 150, 105, ${bgOpacity})`,
                        border:
                          count > 0 ? "1px solid rgba(5, 150, 105, 0.3)" : "1px solid transparent",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.7rem",
                        fontWeight: count > 0 ? 700 : 400,
                        color:
                          count > 0
                            ? bgOpacity > 0.6
                              ? "#ffffff"
                              : "var(--text-primary)"
                            : "transparent",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {count > 0 ? count : ""}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 4: Doctor Utilisation & Department Revenue */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
          gap: "1.5rem",
        }}
      >
        {/* Doctor Utilisation Bar Chart */}
        <div className="card" style={{ padding: "1.5rem" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
            Doctor Clinical Utilisation (%)
          </h2>
          <div style={{ height: "240px", width: "100%" }}>
            {doctorUtil.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={doctorUtil} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <YAxis type="category" dataKey="doctorName" tick={{ fontSize: 11 }} width={110} />
                  <Tooltip formatter={(val: unknown) => [`${String(val ?? 0)}%`, "Utilisation"]} />
                  <Bar dataKey="utilisationRate" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-secondary)",
                }}
              >
                No active doctor utilisation records
              </div>
            )}
          </div>
        </div>

        {/* Department Revenue Breakdown */}
        <div className="card" style={{ padding: "1.5rem" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 1rem 0" }}>
            Departmental Revenue Contribution
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {deptRevenue.length > 0 ? (
              deptRevenue.map((d) => (
                <div
                  key={d.departmentId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "0.65rem 0.85rem",
                    borderRadius: "8px",
                    background: "var(--bg-surface-subtle)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>{d.departmentName}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                      {d.appointmentCount} consultations
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "#059669" }}>
                    ₹{d.revenue.toLocaleString("en-IN")}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--text-secondary)" }}>
                No departmental revenue records
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 5: Top At-Risk Upcoming Bookings (Heuristic No-Show Prediction) */}
      <div className="card" style={{ padding: "1.5rem" }}>
        <div style={{ marginBottom: "1rem" }}>
          <h2
            style={{
              fontSize: "1.1rem",
              fontWeight: 700,
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <AlertTriangle size={18} color="#ef4444" />
            <span>Top At-Risk Upcoming Bookings (Transparent Heuristic Score)</span>
          </h2>
          <p
            style={{ margin: "0.25rem 0 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}
          >
            Deterministic risk weights based on past no-show history (40%), booking lead time (25%),
            payment commitment (20%), and off-peak hour (15%)
          </p>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table className="table" style={{ width: "100%", fontSize: "0.85rem" }}>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Scheduled Slot</th>
                <th>Risk Score</th>
                <th>Payment</th>
                <th>Identified Risk Factors</th>
                <th style={{ textAlign: "right" }}>Receptionist Action</th>
              </tr>
            </thead>
            <tbody>
              {atRiskList.length > 0 ? (
                atRiskList.map((item) => (
                  <tr key={item.appointmentId}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.patientName}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                        {item.patientPhone}
                      </div>
                    </td>
                    <td>{item.doctorName}</td>
                    <td>
                      <div>{new Date(item.startAt).toLocaleDateString()}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                        {new Date(item.startAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </td>
                    <td>
                      <span
                        className="badge"
                        style={{
                          background:
                            item.riskLevel === "HIGH"
                              ? "rgba(239, 68, 68, 0.15)"
                              : item.riskLevel === "MEDIUM"
                                ? "rgba(245, 158, 11, 0.15)"
                                : "rgba(5, 150, 105, 0.15)",
                          color:
                            item.riskLevel === "HIGH"
                              ? "#ef4444"
                              : item.riskLevel === "MEDIUM"
                                ? "#f59e0b"
                                : "#059669",
                          fontWeight: 700,
                          fontSize: "0.75rem",
                        }}
                      >
                        {item.riskScore} / 100 ({item.riskLevel})
                      </span>
                    </td>
                    <td>
                      {item.isPaid ? (
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.25rem",
                            color: "#059669",
                          }}
                        >
                          <CheckCircle2 size={14} /> Paid
                        </span>
                      ) : (
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.25rem",
                            color: "#f59e0b",
                          }}
                        >
                          <XCircle size={14} /> Unpaid
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem" }}>
                        {item.riskFactors.map((factor, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: "0.75rem",
                              color: "var(--text-secondary)",
                            }}
                          >
                            • {factor}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {item.patientPhone !== "N/A" ? (
                        <a
                          href={`tel:${item.patientPhone}`}
                          className="btn btn-secondary"
                          style={{
                            padding: "0.3rem 0.6rem",
                            fontSize: "0.75rem",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.3rem",
                          }}
                        >
                          <PhoneCall size={12} />
                          <span>Call Patient</span>
                        </a>
                      ) : (
                        <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                          No Phone
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    style={{ textAlign: "center", padding: "2rem", color: "var(--text-secondary)" }}
                  >
                    No upcoming at-risk bookings detected
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

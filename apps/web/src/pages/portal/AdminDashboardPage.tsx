import React, { useState, useEffect, useCallback } from "react";
import { apiClient } from "../../api/client.js";
import {
  ShieldAlert,
  Users,
  Bed as BedIcon,
  FileSearch,
  Settings as SettingsIcon,
  UserPlus,
  CheckCircle,
  XCircle,
  RefreshCw,
  Eye,
  BarChart3,
} from "lucide-react";
import { AnalyticsDashboardTab } from "../../components/admin/AnalyticsDashboardTab.js";
import { LiveBedBoard } from "../../components/ipd/LiveBedBoard.js";

interface StaffUser {
  _id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  status: "ACTIVE" | "SUSPENDED";
  isVerified: boolean;
  createdAt: string;
}

interface AuditLogEntry {
  _id: string;
  actorEmail?: string | null;
  role?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  diff?: unknown;
  at: string;
}

interface SystemSettingsData {
  clinicName: string;
  clinicAddress: string;
  emergencyPhone: string;
  defaultSlotDurationMin: number;
  gstPercentage: number;
  cancellationRefundCutoffHours: number;
}

export const AdminDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"ANALYTICS" | "STAFF" | "BEDS" | "AUDIT" | "SETTINGS">(
    "STAFF"
  );

  // Staff State
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>("");
  const [staffSearch, setStaffSearch] = useState<string>("");
  const [isLoadingStaff, setIsLoadingStaff] = useState(true);
  const [createStaffOpen, setCreateStaffOpen] = useState(false);
  const [newStaffData, setNewStaffData] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "DOCTOR",
    phone: "",
    specialization: "General Medicine",
    consultationFee: 800,
  });

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditFilterAction, setAuditFilterAction] = useState("");
  const [auditFilterResource, setAuditFilterResource] = useState("");
  const [isLoadingAudit, setIsLoadingAudit] = useState(true);
  const [inspectedLog, setInspectedLog] = useState<AuditLogEntry | null>(null);

  // System Settings State
  const [settings, setSettings] = useState<SystemSettingsData>({
    clinicName: "MediCare 360 Super Specialty Hospital",
    clinicAddress: "Sector 62, Institutional Area, Noida, UP - 201309",
    emergencyPhone: "+91 1800-360-9999",
    defaultSlotDurationMin: 15,
    gstPercentage: 18,
    cancellationRefundCutoffHours: 24,
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSavedSuccess, setSettingsSavedSuccess] = useState(false);

  // 1. Fetch Staff Users
  const fetchStaff = useCallback(async () => {
    setIsLoadingStaff(true);
    try {
      let query = "/admin/users?limit=50";
      if (staffRoleFilter) query += `&role=${staffRoleFilter}`;
      if (staffSearch) query += `&search=${encodeURIComponent(staffSearch)}`;
      const res = await apiClient.get(query);
      if (res.data?.success) {
        setStaffUsers(res.data.data.users || []);
      }
    } catch {
      // Fallback
    } finally {
      setIsLoadingStaff(false);
    }
  }, [staffRoleFilter, staffSearch]);

  // 2. Fetch Audit Logs
  const fetchAuditLogs = useCallback(
    async (page = 1) => {
      setIsLoadingAudit(true);
      try {
        let query = `/audit?page=${page}&limit=15`;
        if (auditFilterAction) query += `&action=${encodeURIComponent(auditFilterAction)}`;
        if (auditFilterResource)
          query += `&resourceType=${encodeURIComponent(auditFilterResource)}`;
        const res = await apiClient.get(query);
        if (res.data?.success) {
          setAuditLogs(res.data.data.logs || []);
          if (res.data.meta?.totalPages) {
            setAuditTotalPages(res.data.meta.totalPages);
          }
        }
      } catch {
        // Fallback
      } finally {
        setIsLoadingAudit(false);
      }
    },
    [auditFilterAction, auditFilterResource]
  );

  // 3. Fetch Settings
  const fetchSettings = useCallback(async () => {
    try {
      const res = await apiClient.get("/settings");
      if (res.data?.success && res.data.data?.settings) {
        setSettings(res.data.data.settings);
      }
    } catch {
      // Default
    }
  }, []);

  useEffect(() => {
    void fetchStaff();
    void fetchAuditLogs(auditPage);
    void fetchSettings();
  }, [fetchStaff, fetchAuditLogs, fetchSettings, auditPage]);

  // Toggle user status
  const handleToggleUserStatus = async (user: StaffUser) => {
    const nextStatus = user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    try {
      await apiClient.patch(`/admin/users/${user._id}/status`, { status: nextStatus });
      await fetchStaff();
    } catch {
      alert("Failed to update user status.");
    }
  };

  // Create Staff
  const handleCreateStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post("/admin/users/staff", newStaffData);
      setCreateStaffOpen(false);
      setNewStaffData({
        fullName: "",
        email: "",
        password: "",
        role: "DOCTOR",
        phone: "",
        specialization: "General Medicine",
        consultationFee: 800,
      });
      await fetchStaff();
      alert("Staff user created successfully!");
    } catch {
      alert("Failed to create staff user. Check password complexity and unique email.");
    }
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsSavedSuccess(false);
    try {
      await apiClient.put("/settings", settings);
      setSettingsSavedSuccess(true);
      setTimeout(() => setSettingsSavedSuccess(false), 3000);
    } catch {
      alert("Failed to save settings.");
    } finally {
      setIsSavingSettings(false);
    }
  };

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
              <ShieldAlert size={28} />
            </div>
            <div>
              <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>
                Hospital Administration Portal
              </h1>
              <p
                style={{
                  margin: "0.25rem 0 0 0",
                  color: "var(--text-secondary)",
                  fontSize: "0.875rem",
                }}
              >
                Staff Management, IPD Bed Board, Immutable DPDP Audit Inspector & System Settings
              </p>
            </div>
          </div>

          {/* Tab Navigation */}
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
              onClick={() => setActiveTab("ANALYTICS")}
              className={`btn ${activeTab === "ANALYTICS" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <BarChart3 size={16} />
              <span>Analytics & KPIs</span>
            </button>
            <button
              onClick={() => setActiveTab("STAFF")}
              className={`btn ${activeTab === "STAFF" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <Users size={16} />
              <span>Staff ({staffUsers.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("BEDS")}
              className={`btn ${activeTab === "BEDS" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <BedIcon size={16} />
              <span>IPD Bed Board</span>
            </button>
            <button
              onClick={() => setActiveTab("AUDIT")}
              className={`btn ${activeTab === "AUDIT" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <FileSearch size={16} />
              <span>Audit Logs</span>
            </button>
            <button
              onClick={() => setActiveTab("SETTINGS")}
              className={`btn ${activeTab === "SETTINGS" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
            >
              <SettingsIcon size={16} />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* --------------------------------------------------------------- */}
        {/* TAB 0: ADVANCED CLINICAL & REVENUE ANALYTICS */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "ANALYTICS" && <AnalyticsDashboardTab />}

        {/* --------------------------------------------------------------- */}
        {/* TAB 1: STAFF & USER MANAGEMENT */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "STAFF" && (
          <div>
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
                    Staff & Doctor Directory
                  </h2>
                  <p
                    style={{
                      margin: "0.25rem 0 0 0",
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    Manage hospital medical personnel, role access, and account status.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                  <select
                    className="input"
                    style={{ maxWidth: "160px" }}
                    value={staffRoleFilter}
                    onChange={(e) => setStaffRoleFilter(e.target.value)}
                  >
                    <option value="">All Roles</option>
                    <option value="DOCTOR">Doctor</option>
                    <option value="RECEPTIONIST">Receptionist</option>
                    <option value="ADMIN">Admin</option>
                    <option value="PATIENT">Patient</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Search staff..."
                    className="input"
                    style={{ maxWidth: "200px" }}
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                  />
                  <button
                    onClick={() => setCreateStaffOpen(true)}
                    className="btn btn-primary"
                    style={{ padding: "0.5rem 1rem", fontSize: "0.875rem" }}
                  >
                    <UserPlus size={16} />
                    <span>Add Staff User</span>
                  </button>
                </div>
              </div>

              {isLoadingStaff ? (
                <div style={{ padding: "3rem", textAlign: "center" }}>
                  <div className="skeleton" style={{ height: "180px", borderRadius: "12px" }} />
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
                        <th style={{ padding: "0.75rem 1rem" }}>Full Name</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Email Address</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Phone</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Role</th>
                        <th style={{ padding: "0.75rem 1rem" }}>Status</th>
                        <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffUsers.map((u) => (
                        <tr key={u._id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                          <td style={{ padding: "1rem", fontWeight: 700 }}>{u.fullName}</td>
                          <td style={{ padding: "1rem", color: "var(--text-secondary)" }}>
                            {u.email}
                          </td>
                          <td style={{ padding: "1rem", color: "var(--text-muted)" }}>
                            {u.phone || "---"}
                          </td>
                          <td style={{ padding: "1rem" }}>
                            <span
                              style={{
                                fontSize: "0.75rem",
                                fontWeight: 700,
                                padding: "0.2rem 0.5rem",
                                borderRadius: "6px",
                                background:
                                  u.role === "ADMIN"
                                    ? "rgba(147, 51, 234, 0.15)"
                                    : u.role === "DOCTOR"
                                      ? "rgba(5, 150, 105, 0.15)"
                                      : "rgba(245, 158, 11, 0.15)",
                                color:
                                  u.role === "ADMIN"
                                    ? "#9333ea"
                                    : u.role === "DOCTOR"
                                      ? "var(--primary-700)"
                                      : "#b45309",
                              }}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td style={{ padding: "1rem" }}>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.3rem",
                                fontSize: "0.8125rem",
                                fontWeight: 700,
                                color: u.status === "ACTIVE" ? "#10b981" : "#ef4444",
                              }}
                            >
                              {u.status === "ACTIVE" ? (
                                <CheckCircle size={14} />
                              ) : (
                                <XCircle size={14} />
                              )}
                              <span>{u.status}</span>
                            </span>
                          </td>
                          <td style={{ padding: "1rem", textAlign: "right" }}>
                            <button
                              onClick={() => handleToggleUserStatus(u)}
                              className={`btn ${u.status === "ACTIVE" ? "btn-outline" : "btn-secondary"}`}
                              style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                            >
                              {u.status === "ACTIVE" ? "Suspend" : "Activate"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Create Staff Modal */}
            {createStaffOpen && (
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(0, 0, 0, 0.6)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 50,
                  padding: "1rem",
                }}
              >
                <div className="card" style={{ maxWidth: "520px", width: "100%", padding: "2rem" }}>
                  <h2 style={{ fontSize: "1.375rem", fontWeight: 800, margin: "0 0 0.5rem 0" }}>
                    Add New Staff Member
                  </h2>
                  <p
                    style={{
                      margin: "0 0 1.25rem 0",
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    Provision credentials with mandatory password security and role isolation.
                  </p>

                  <form onSubmit={handleCreateStaffSubmit}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
                      <div>
                        <label
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            color: "var(--text-secondary)",
                          }}
                        >
                          Role
                        </label>
                        <select
                          className="input"
                          value={newStaffData.role}
                          onChange={(e) =>
                            setNewStaffData({ ...newStaffData, role: e.target.value })
                          }
                        >
                          <option value="DOCTOR">Doctor</option>
                          <option value="RECEPTIONIST">Receptionist</option>
                          <option value="ADMIN">Administrator</option>
                        </select>
                      </div>

                      <div>
                        <label
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            color: "var(--text-secondary)",
                          }}
                        >
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Dr. Preeti Rao"
                          className="input"
                          value={newStaffData.fullName}
                          onChange={(e) =>
                            setNewStaffData({ ...newStaffData, fullName: e.target.value })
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
                          Official Email
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="preeti.rao@medicare360.local"
                          className="input"
                          value={newStaffData.email}
                          onChange={(e) =>
                            setNewStaffData({ ...newStaffData, email: e.target.value })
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
                          Initial Password
                        </label>
                        <input
                          type="password"
                          required
                          placeholder="Min 8 chars with uppercase & number"
                          className="input"
                          value={newStaffData.password}
                          onChange={(e) =>
                            setNewStaffData({ ...newStaffData, password: e.target.value })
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
                          Contact Phone
                        </label>
                        <input
                          type="tel"
                          placeholder="9876543210"
                          className="input"
                          value={newStaffData.phone}
                          onChange={(e) =>
                            setNewStaffData({ ...newStaffData, phone: e.target.value })
                          }
                        />
                      </div>

                      {newStaffData.role === "DOCTOR" && (
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "0.75rem",
                          }}
                        >
                          <div>
                            <label
                              style={{
                                fontSize: "0.75rem",
                                fontWeight: 600,
                                color: "var(--text-secondary)",
                              }}
                            >
                              Specialization
                            </label>
                            <input
                              type="text"
                              className="input"
                              value={newStaffData.specialization}
                              onChange={(e) =>
                                setNewStaffData({ ...newStaffData, specialization: e.target.value })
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
                              Consultation Fee (₹)
                            </label>
                            <input
                              type="number"
                              className="input"
                              value={newStaffData.consultationFee}
                              onChange={(e) =>
                                setNewStaffData({
                                  ...newStaffData,
                                  consultationFee: parseInt(e.target.value, 10) || 800,
                                })
                              }
                            />
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ flex: 1, padding: "0.6rem" }}
                        >
                          Create User
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreateStaffOpen(false)}
                          className="btn btn-secondary"
                          style={{ padding: "0.6rem 1.25rem" }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* TAB 2: IPD BED & WARD OCCUPANCY MAP */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "BEDS" && <LiveBedBoard userRole="ADMIN" />}

        {/* --------------------------------------------------------------- */}
        {/* TAB 3: IMMUTABLE AUDIT LOG INSPECTOR */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "AUDIT" && (
          <div>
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
                    Immutable Compliance Audit Trail
                  </h2>
                  <p
                    style={{
                      margin: "0.25rem 0 0 0",
                      color: "var(--text-secondary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    Full cryptographic ledger tracking all clinical reads, writes, and
                    authentication events (DPDP Act & NABH compliant).
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    placeholder="Filter by Action (e.g. AUTH)..."
                    className="input"
                    style={{ maxWidth: "200px" }}
                    value={auditFilterAction}
                    onChange={(e) => setAuditFilterAction(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Resource (e.g. USER, BED)..."
                    className="input"
                    style={{ maxWidth: "180px" }}
                    value={auditFilterResource}
                    onChange={(e) => setAuditFilterResource(e.target.value)}
                  />
                  <button
                    onClick={() => fetchAuditLogs(1)}
                    className="btn btn-secondary"
                    style={{ padding: "0.5rem 0.85rem" }}
                  >
                    <RefreshCw size={16} />
                  </button>
                </div>
              </div>

              {isLoadingAudit ? (
                <div style={{ padding: "3rem", textAlign: "center" }}>
                  <div className="skeleton" style={{ height: "180px", borderRadius: "12px" }} />
                </div>
              ) : auditLogs.length === 0 ? (
                <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <FileSearch size={40} style={{ margin: "0 auto 0.75rem auto", opacity: 0.5 }} />
                  <p style={{ fontWeight: 600 }}>No audit log entries matching filters.</p>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}
                  >
                    <thead>
                      <tr
                        style={{
                          borderBottom: "1px solid var(--border-color)",
                          textAlign: "left",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <th style={{ padding: "0.6rem 0.75rem" }}>Timestamp</th>
                        <th style={{ padding: "0.6rem 0.75rem" }}>Action</th>
                        <th style={{ padding: "0.6rem 0.75rem" }}>Resource</th>
                        <th style={{ padding: "0.6rem 0.75rem" }}>Actor</th>
                        <th style={{ padding: "0.6rem 0.75rem" }}>Role</th>
                        <th style={{ padding: "0.6rem 0.75rem", textAlign: "right" }}>Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log._id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                          <td
                            style={{
                              padding: "0.75rem",
                              color: "var(--text-muted)",
                              fontSize: "0.8125rem",
                            }}
                          >
                            {new Date(log.at).toLocaleString("en-IN")}
                          </td>
                          <td style={{ padding: "0.75rem", fontWeight: 700 }}>{log.action}</td>
                          <td
                            style={{
                              padding: "0.75rem",
                              color: "var(--primary-700)",
                              fontWeight: 600,
                            }}
                          >
                            {log.resourceType}
                          </td>
                          <td style={{ padding: "0.75rem", color: "var(--text-secondary)" }}>
                            {log.actorEmail || "System Agent"}
                          </td>
                          <td style={{ padding: "0.75rem" }}>
                            <span
                              style={{
                                fontSize: "0.75rem",
                                padding: "0.15rem 0.4rem",
                                borderRadius: "4px",
                                background: "var(--bg-surface-subtle)",
                              }}
                            >
                              {log.role || "SYSTEM"}
                            </span>
                          </td>
                          <td style={{ padding: "0.75rem", textAlign: "right" }}>
                            <button
                              onClick={() => setInspectedLog(log)}
                              className="btn btn-secondary"
                              style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem" }}
                            >
                              <Eye size={12} />
                              <span>Diff</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination controls */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "1rem",
                }}
              >
                <span style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                  Page {auditPage} of {auditTotalPages}
                </span>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    disabled={auditPage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="btn btn-secondary"
                    style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                  >
                    Previous
                  </button>
                  <button
                    disabled={auditPage >= auditTotalPages}
                    onClick={() => setAuditPage((p) => p + 1)}
                    className="btn btn-secondary"
                    style={{ padding: "0.35rem 0.75rem", fontSize: "0.8125rem" }}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>

            {/* Inspect Drawer/Modal */}
            {inspectedLog && (
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(0, 0, 0, 0.6)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 50,
                  padding: "1rem",
                }}
              >
                <div
                  className="card"
                  style={{ maxWidth: "600px", width: "100%", padding: "1.75rem" }}
                >
                  <h3 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0 0 0.5rem 0" }}>
                    Audit Entry: {inspectedLog.action}
                  </h3>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      color: "var(--text-secondary)",
                      marginBottom: "1rem",
                    }}
                  >
                    Resource: <strong>{inspectedLog.resourceType}</strong> • ID:{" "}
                    <code>{inspectedLog.resourceId || "N/A"}</code>
                  </div>

                  <div
                    style={{
                      background: "var(--bg-surface-subtle)",
                      padding: "1rem",
                      borderRadius: "10px",
                      maxHeight: "280px",
                      overflowY: "auto",
                    }}
                  >
                    <pre style={{ margin: 0, fontSize: "0.75rem", fontFamily: "monospace" }}>
                      {JSON.stringify(inspectedLog.diff || inspectedLog, null, 2)}
                    </pre>
                  </div>

                  <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
                    <button
                      onClick={() => setInspectedLog(null)}
                      className="btn btn-primary"
                      style={{ padding: "0.5rem 1rem" }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* TAB 4: SYSTEM SETTINGS */}
        {/* --------------------------------------------------------------- */}
        {activeTab === "SETTINGS" && (
          <div className="card" style={{ padding: "2rem", maxWidth: "700px" }}>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0 0 0.35rem 0" }}>
              Hospital System Configuration
            </h2>
            <p
              style={{
                margin: "0 0 1.5rem 0",
                color: "var(--text-secondary)",
                fontSize: "0.875rem",
              }}
            >
              Core operational rules, taxation, refund cancellation policies, and institution
              branding.
            </p>

            {settingsSavedSuccess && (
              <div
                style={{
                  background: "rgba(16, 185, 129, 0.12)",
                  border: "1px solid #10b981",
                  color: "#10b981",
                  padding: "0.75rem 1rem",
                  borderRadius: "8px",
                  fontWeight: 700,
                  fontSize: "0.875rem",
                  marginBottom: "1.25rem",
                }}
              >
                ✓ System settings successfully updated and broadcast to all nodes!
              </div>
            )}

            <form onSubmit={handleSaveSettings}>
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <div>
                  <label
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "var(--text-secondary)",
                    }}
                  >
                    Hospital Name
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    value={settings.clinicName}
                    onChange={(e) => setSettings({ ...settings, clinicName: e.target.value })}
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
                    Hospital Address
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    value={settings.clinicAddress}
                    onChange={(e) => setSettings({ ...settings, clinicAddress: e.target.value })}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-secondary)",
                      }}
                    >
                      Emergency Hotline
                    </label>
                    <input
                      type="text"
                      required
                      className="input"
                      value={settings.emergencyPhone}
                      onChange={(e) => setSettings({ ...settings, emergencyPhone: e.target.value })}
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
                      Default Slot Duration (Mins)
                    </label>
                    <input
                      type="number"
                      required
                      className="input"
                      value={settings.defaultSlotDurationMin}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          defaultSlotDurationMin: parseInt(e.target.value, 10) || 15,
                        })
                      }
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-secondary)",
                      }}
                    >
                      GST Tax Rate (%)
                    </label>
                    <input
                      type="number"
                      required
                      className="input"
                      value={settings.gstPercentage}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setSettings({
                          ...settings,
                          gstPercentage: Number.isNaN(val) ? 18 : val,
                        });
                      }}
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
                      Refund Cancellation Cutoff (Hours)
                    </label>
                    <input
                      type="number"
                      required
                      className="input"
                      value={settings.cancellationRefundCutoffHours}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setSettings({
                          ...settings,
                          cancellationRefundCutoffHours: Number.isNaN(val) ? 24 : val,
                        });
                      }}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="btn btn-primary"
                  style={{
                    alignSelf: "flex-start",
                    marginTop: "0.75rem",
                    padding: "0.65rem 1.5rem",
                    fontWeight: 700,
                  }}
                >
                  <span>{isSavingSettings ? "Saving Settings..." : "Save System Settings"}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { apiClient } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";
import {
  Activity,
  Lock,
  Mail,
  AlertCircle,
  ArrowRight,
  UserCheck,
  Stethoscope,
  ClipboardList,
  ShieldCheck,
} from "lucide-react";

const DEMO_ACCOUNTS = [
  {
    label: "Patient Demo",
    role: "PATIENT",
    email: "patient.anand@medicare360.com",
    password: "Patient@123",
    icon: UserCheck,
  },
  {
    label: "Doctor Demo",
    role: "DOCTOR",
    email: "doctor.vikram@medicare360.com",
    password: "Doctor@123",
    icon: Stethoscope,
  },
  {
    label: "Receptionist Demo",
    role: "RECEPTIONIST",
    email: "receptionist.priya@medicare360.com",
    password: "Reception@123",
    icon: ClipboardList,
  },
  {
    label: "Admin Demo",
    role: "ADMIN",
    email: "admin@medicare360.com",
    password: "Admin@123",
    icon: ShieldCheck,
  },
] as const;

function getDefaultRouteForRole(role?: string): string {
  switch (role) {
    case "DOCTOR":
      return "/portal/doctor";
    case "RECEPTIONIST":
      return "/portal/reception";
    case "ADMIN":
      return "/portal/admin";
    default:
      return "/portal/appointments";
  }
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const response = await apiClient.post("/auth/login", {
        email: email.trim(),
        password,
      });

      if (response.data?.success) {
        const { accessToken, refreshToken, user } = response.data.data;
        login(accessToken, refreshToken, user);

        const from =
          (location.state as { from?: { pathname: string } })?.from?.pathname ||
          getDefaultRouteForRole(user?.role);
        navigate(from, { replace: true });
      } else {
        setErrorMsg(response.data?.error?.message || "Invalid credentials");
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setErrorMsg(axiosErr.response?.data?.error?.message || "Invalid email or password");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "75vh",
        padding: "2rem 1rem",
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: "440px",
          width: "100%",
          padding: "2.5rem 2rem",
          boxShadow: "var(--shadow-xl)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              margin: "0 auto 1rem auto",
            }}
          >
            <Activity size={26} />
          </div>
          <h1
            style={{
              fontSize: "1.625rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.25rem",
            }}
          >
            Welcome Back
          </h1>
          <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
            Sign in to access your appointments and live OPD queue
          </p>
        </div>

        {errorMsg && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "var(--status-danger-bg)",
              color: "var(--status-danger-text)",
              padding: "0.75rem 1rem",
              borderRadius: "var(--radius-md)",
              fontSize: "0.875rem",
              marginBottom: "1.25rem",
              border: "1px solid rgba(239, 68, 68, 0.2)",
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="email">
              Email Address
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="email"
                type="email"
                className="form-input"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.com"
                style={{ paddingLeft: "2.25rem" }}
              />
              <Mail
                size={16}
                style={{
                  position: "absolute",
                  left: "0.75rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                }}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: "1.5rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="form-label" htmlFor="password">
                Password
              </label>
              <Link
                to="/forgot-password"
                style={{ fontSize: "0.8125rem", color: "var(--primary-600)", fontWeight: 600 }}
              >
                Forgot Password?
              </Link>
            </div>
            <div style={{ position: "relative" }}>
              <input
                id="password"
                type="password"
                className="form-input"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                style={{ paddingLeft: "2.25rem" }}
              />
              <Lock
                size={16}
                style={{
                  position: "absolute",
                  left: "0.75rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                }}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", padding: "0.75rem", fontSize: "1rem" }}
            disabled={isLoading}
          >
            <span>{isLoading ? "Signing In..." : "Sign In to Portal"}</span>
            <ArrowRight size={16} />
          </button>
        </form>

        {/* One-Click Demo Credentials Helper */}
        <div
          style={{
            marginTop: "1.5rem",
            padding: "0.875rem",
            background: "var(--bg-surface-subtle)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-subtle)",
          }}
        >
          <div
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "var(--text-main)",
              marginBottom: "0.5rem",
            }}
          >
            Quick Demo Fill (click to auto-fill credentials):
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "0.5rem",
            }}
          >
            {DEMO_ACCOUNTS.map((demo) => {
              const Icon = demo.icon;
              const isSelected = email === demo.email && password === demo.password;
              return (
                <button
                  key={demo.role}
                  type="button"
                  onClick={() => {
                    setEmail(demo.email);
                    setPassword(demo.password);
                    setErrorMsg(null);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    padding: "0.5rem 0.625rem",
                    borderRadius: "var(--radius-sm)",
                    border: isSelected
                      ? "1px solid var(--primary-500)"
                      : "1px solid var(--border-subtle)",
                    background: isSelected ? "rgba(16, 185, 129, 0.12)" : "var(--bg-surface)",
                    color: "var(--text-main)",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <Icon size={14} style={{ color: "var(--primary-500)", flexShrink: 0 }} />
                  <span>{demo.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            textAlign: "center",
            marginTop: "1.5rem",
            fontSize: "0.875rem",
            color: "var(--text-secondary)",
          }}
        >
          Don't have an account?{" "}
          <Link to="/register" style={{ color: "var(--primary-600)", fontWeight: 700 }}>
            Create Patient Account
          </Link>
        </div>
      </div>
    </div>
  );
};

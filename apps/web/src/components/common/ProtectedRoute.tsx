import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.js";
import { ShieldAlert } from "lucide-react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="container" style={{ padding: "4rem 1.25rem", textAlign: "center" }}>
        <div
          className="skeleton"
          style={{ height: "200px", borderRadius: "16px", maxWidth: "600px", margin: "0 auto" }}
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return (
      <div className="container" style={{ padding: "4rem 1.25rem", textAlign: "center" }}>
        <div className="card" style={{ maxWidth: "480px", margin: "0 auto", padding: "3rem 2rem" }}>
          <ShieldAlert
            size={48}
            style={{ color: "var(--status-danger-text)", margin: "0 auto 1rem auto" }}
          />
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "0.5rem" }}>
            403 - Access Restricted
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
            You do not have administrative or authorized permissions to view this clinical area.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

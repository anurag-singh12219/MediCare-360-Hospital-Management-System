import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Home, Stethoscope } from "lucide-react";

export const NotFoundPage: React.FC = () => {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "70vh",
        padding: "2rem 1rem",
        textAlign: "center",
      }}
    >
      <div className="card" style={{ maxWidth: "480px", padding: "3rem 2rem" }}>
        <div
          style={{
            width: "64px",
            height: "64px",
            borderRadius: "50%",
            background: "var(--status-danger-bg)",
            color: "var(--status-danger-text)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 1.5rem auto",
          }}
        >
          <AlertTriangle size={32} />
        </div>
        <h1
          style={{
            fontSize: "2rem",
            fontWeight: 800,
            color: "var(--text-main)",
            marginBottom: "0.5rem",
          }}
        >
          404 - Page Not Found
        </h1>
        <p
          style={{
            color: "var(--text-secondary)",
            marginBottom: "2rem",
            fontSize: "0.9375rem",
            lineHeight: 1.5,
          }}
        >
          The hospital resource or patient portal view you are looking for does not exist or has
          been relocated.
        </p>

        <div style={{ display: "flex", gap: "1rem", justifyContent: "center" }}>
          <Link to="/" className="btn btn-primary">
            <Home size={16} />
            <span>Return to Home</span>
          </Link>
          <Link to="/doctors" className="btn btn-secondary">
            <Stethoscope size={16} />
            <span>Find Doctors</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

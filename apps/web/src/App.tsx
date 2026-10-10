import React from "react";
import { UserRole, AppointmentStatus } from "@medicare360/shared";

export function App(): React.JSX.Element {
  return (
    <div
      style={{
        maxWidth: 800,
        margin: "40px auto",
        padding: 24,
        background: "#fff",
        borderRadius: 12,
        boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
      }}
    >
      <header style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: 16, marginBottom: 24 }}>
        <h1 style={{ color: "#059669", fontSize: "1.75rem", fontWeight: 700 }}>MediCare 360</h1>
        <p style={{ color: "#64748b", marginTop: 4 }}>
          Full-Stack Hospital Management System (Phase 0 Bootstrap)
        </p>
      </header>

      <main>
        <section style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 600, marginBottom: 8 }}>
            Monorepo Verification
          </h2>
          <div
            style={{
              padding: 12,
              background: "#ecfdf5",
              border: "1px solid #a7f3d0",
              borderRadius: 8,
              color: "#065f46",
            }}
          >
            ✓ Core shared package loaded successfully.
          </div>
        </section>

        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 600, color: "#334155", marginBottom: 6 }}>
            Shared Roles:
          </h3>
          <ul style={{ display: "flex", gap: 8, listStyle: "none" }}>
            {Object.values(UserRole).map((role) => (
              <li
                key={role}
                style={{
                  padding: "4px 10px",
                  background: "#f1f5f9",
                  borderRadius: 999,
                  fontSize: "0.85rem",
                  fontWeight: 500,
                }}
              >
                {role}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 600, color: "#334155", marginBottom: 6 }}>
            Appointment Status Count:
          </h3>
          <p style={{ color: "#475569" }}>
            Tracking <strong>{Object.keys(AppointmentStatus).length}</strong> distinct lifecycle
            states in strict state machine.
          </p>
        </section>
      </main>
    </div>
  );
}

export default App;

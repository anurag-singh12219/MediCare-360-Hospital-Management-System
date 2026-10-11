import React from "react";
import { Link } from "react-router-dom";
import { Activity, ShieldCheck, Heart, MapPin, Mail, Phone, ExternalLink } from "lucide-react";

export const Footer: React.FC = () => {
  return (
    <footer
      style={{
        background: "var(--bg-surface)",
        borderTop: "1px solid var(--border-light)",
        marginTop: "auto",
        paddingTop: "3.5rem",
        paddingBottom: "2rem",
      }}
    >
      <div className="container">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "2.5rem",
            marginBottom: "3rem",
          }}
        >
          {/* Column 1: Hospital Mission & Accreditations */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.625rem",
                marginBottom: "1rem",
              }}
            >
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "8px",
                  background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ffffff",
                }}
              >
                <Activity size={20} />
              </div>
              <span style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--primary-700)" }}>
                MediCare <span style={{ color: "var(--text-main)" }}>360</span>
              </span>
            </div>
            <p
              style={{
                color: "var(--text-secondary)",
                fontSize: "0.875rem",
                lineHeight: 1.6,
                marginBottom: "1.25rem",
              }}
            >
              India's premier digital-first super-specialty hospital, delivering compassionate
              healthcare with cutting-edge medical technology and zero-delay OPD queues.
            </p>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <span className="badge badge-success">
                <ShieldCheck size={12} /> NABH Accredited
              </span>
              <span className="badge badge-info">
                <ShieldCheck size={12} /> JCI Certified
              </span>
            </div>
          </div>

          {/* Column 2: Centers of Excellence */}
          <div>
            <h4
              style={{
                fontSize: "0.9375rem",
                fontWeight: 700,
                marginBottom: "1rem",
                color: "var(--text-main)",
              }}
            >
              Centers of Excellence
            </h4>
            <ul
              style={{
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "0.6rem",
                fontSize: "0.875rem",
                color: "var(--text-secondary)",
              }}
            >
              <li>
                <Link to="/doctors?dept=cardiology" style={{ transition: "color 0.2s" }}>
                  Cardiac Sciences & Angioplasty
                </Link>
              </li>
              <li>
                <Link to="/doctors?dept=neurology" style={{ transition: "color 0.2s" }}>
                  Neurosciences & Stroke Care
                </Link>
              </li>
              <li>
                <Link to="/doctors?dept=orthopedics" style={{ transition: "color 0.2s" }}>
                  Orthopedics & Joint Replacement
                </Link>
              </li>
              <li>
                <Link to="/doctors?dept=pediatrics" style={{ transition: "color 0.2s" }}>
                  Pediatrics & Neonatology
                </Link>
              </li>
              <li>
                <Link to="/doctors?dept=dermatology" style={{ transition: "color 0.2s" }}>
                  Dermatology & Hair Restoration
                </Link>
              </li>
              <li>
                <Link to="/doctors?dept=general-medicine" style={{ transition: "color 0.2s" }}>
                  Internal & Preventive Medicine
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Patient Care Links */}
          <div>
            <h4
              style={{
                fontSize: "0.9375rem",
                fontWeight: 700,
                marginBottom: "1rem",
                color: "var(--text-main)",
              }}
            >
              Patient Portals & Services
            </h4>
            <ul
              style={{
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "0.6rem",
                fontSize: "0.875rem",
                color: "var(--text-secondary)",
              }}
            >
              <li>
                <Link to="/doctors">Find a Doctor & Live Slots</Link>
              </li>
              <li>
                <Link to="/packages">Executive Health Checkup Packages</Link>
              </li>
              <li>
                <Link to="/portal/appointments">Manage Appointments & Invoices</Link>
              </li>
              <li>
                <Link to="/portal/queue">Live OPD Queue Tracker</Link>
              </li>
              <li>
                <Link to="/portal/timeline">Digital Medical Records & Consent</Link>
              </li>
              <li>
                <a
                  href="/api/v1/health"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}
                >
                  <span>System Status & SLA</span> <ExternalLink size={12} />
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact & Hospital Address */}
          <div>
            <h4
              style={{
                fontSize: "0.9375rem",
                fontWeight: 700,
                marginBottom: "1rem",
                color: "var(--text-main)",
              }}
            >
              24/7 Hospital Campus
            </h4>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
                fontSize: "0.875rem",
                color: "var(--text-secondary)",
              }}
            >
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                <MapPin
                  size={16}
                  style={{ color: "var(--primary-600)", flexShrink: 0, marginTop: "0.2rem" }}
                />
                <span>
                  Sector 44, Institutional Area, Gurugram, National Capital Region, India - 122003
                </span>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <Phone size={16} style={{ color: "var(--primary-600)", flexShrink: 0 }} />
                <span>Emergency: 1800-360-9999 / +91 124 456 7890</span>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <Mail size={16} style={{ color: "var(--primary-600)", flexShrink: 0 }} />
                <span>care@medicare360.com</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Compliance & Copyright */}
        <div
          style={{
            borderTop: "1px solid var(--border-light)",
            paddingTop: "1.5rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.75rem",
            alignItems: "center",
            textAlign: "center",
            fontSize: "0.8125rem",
            color: "var(--text-muted)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
            <span>Built with</span> <Heart size={13} style={{ color: "#ef4444" }} />{" "}
            <span>for Clinical Safety & Human Well-being</span>
          </div>
          <p>
            Compliant with the Digital Personal Data Protection Act (DPDP Act 2023), ISO/IEC 27001,
            and Clinical Establishments Act. All electronic prescriptions and medical invoices are
            digitally verifiable.
          </p>
          <p>© {new Date().getFullYear()} MediCare 360 Hospital Network. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

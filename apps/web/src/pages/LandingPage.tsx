import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Calendar,
  ShieldCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Zap,
} from "lucide-react";

export const LandingPage: React.FC = () => {
  const { t } = useTranslation();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const departments = [
    {
      name: "Cardiology",
      slug: "cardiology",
      icon: "❤️",
      desc: "Heart Care, ECG & Interventional Angioplasty",
    },
    {
      name: "Neurology",
      slug: "neurology",
      icon: "🧠",
      desc: "Stroke Management, Brain & Spine Therapy",
    },
    {
      name: "Orthopedics",
      slug: "orthopedics",
      icon: "🦴",
      desc: "Joint Replacement, Trauma & Sports Medicine",
    },
    {
      name: "Pediatrics",
      slug: "pediatrics",
      icon: "👶",
      desc: "Child Health, Neonatology & Immunization",
    },
    {
      name: "Dermatology",
      slug: "dermatology",
      icon: "✨",
      desc: "Clinical Dermatology, Allergy & Laser",
    },
    {
      name: "General Medicine",
      slug: "general-medicine",
      icon: "🩺",
      desc: "Preventive Care, Diabetes & Lifestyle Disorders",
    },
  ];

  const featuredDoctors = [
    {
      name: "Dr. Rajesh K. Sharma",
      dept: "Senior Interventional Cardiologist",
      qual: "MBBS, MD, DM (Cardiology)",
      exp: "18+ yrs exp",
      fee: "₹1,200",
      rating: "4.9",
      img: "/seed-images/D1.png",
      id: "doc-1",
    },
    {
      name: "Dr. Ananya Iyer",
      dept: "Chief Neurologist & Stroke Specialist",
      qual: "MBBS, MD, DM (Neurology)",
      exp: "14+ yrs exp",
      fee: "₹1,100",
      rating: "4.9",
      img: "/seed-images/D2.png",
      id: "doc-2",
    },
    {
      name: "Dr. Vikramaditya Rathore",
      dept: "Senior Orthopedic & Joint Surgeon",
      qual: "MBBS, MS (Ortho), M.Ch",
      exp: "20+ yrs exp",
      fee: "₹1,300",
      rating: "5.0",
      img: "/seed-images/D3.png",
      id: "doc-3",
    },
    {
      name: "Dr. Priya Sengupta",
      dept: "Senior Consultant Pediatrician",
      qual: "MBBS, MD (Pediatrics), DNB",
      exp: "12+ yrs exp",
      fee: "₹900",
      rating: "4.8",
      img: "/seed-images/D4.png",
      id: "doc-4",
    },
  ];

  const packages = [
    {
      name: "Comprehensive Executive Health Checkup",
      price: "₹3,999",
      originalPrice: "₹7,500",
      testsCount: "72 Lab & Diagnostic Tests",
      tests: [
        "CBC & ESR Profile",
        "Lipid & Cardiac Markers",
        "Liver & Kidney Functions",
        "HbA1c & Fasting Glucose",
        "Thyroid Profile (T3, T4, TSH)",
      ],
      popular: true,
    },
    {
      name: "Senior Citizen Wellness Package",
      price: "₹4,499",
      originalPrice: "₹8,200",
      testsCount: "65 Lab & Radiography Tests",
      tests: [
        "Bone Density DEXA Scan",
        "Cardiac Stress Echo",
        "Vitamin D & B12 Levels",
        "Renal Clearance Profile",
        "Physician Consultation Included",
      ],
      popular: false,
    },
    {
      name: "Cardiovascular Risk Health Screening",
      price: "₹2,999",
      originalPrice: "₹5,500",
      testsCount: "48 Specialized Markers",
      tests: [
        "Electrocardiogram (ECG)",
        "High-Sensitivity CRP",
        "Apo-B Lipoprotein",
        "Homocysteine",
        "Senior Cardiologist Review",
      ],
      popular: false,
    },
  ];

  const faqs = [
    {
      q: "How does MediCare 360 guarantee zero-delay OPD queues?",
      a: "Our patent-pending Live Queue Engine calculates rolling average consultation durations based on the physician's last 20 consultations. Patients can track their real-time token from their mobile phone via WebSockets, allowing you to relax in the cafe or lobby until your number is called.",
    },
    {
      q: "What is the 5-minute appointment hold during checkout?",
      a: "When you select a preferred time slot, our conflict-free booking engine locks it exclusively for you for 300 seconds. No other patient in India can claim this slot while you complete your details and payment.",
    },
    {
      q: "What is the appointment cancellation and refund policy?",
      a: "Cancellations made more than 24 hours prior to appointment receive an automatic 100% gateway refund. Cancellations made 2 to 24 hours prior receive a 50% refund. Cancellations within 2 hours or post-appointment are non-refundable.",
    },
    {
      q: "Are my electronic prescriptions and medical records secure?",
      a: "Yes. In strict compliance with India's Digital Personal Data Protection Act (DPDP Act 2023), your health records are consent-gated. Consulting physicians can only review your timeline if you have an active appointment or grant a temporary access code.",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "5rem", paddingBottom: "4rem" }}>
      {/* 1. Hero Section */}
      <section
        style={{
          background: "linear-gradient(180deg, var(--primary-50) 0%, var(--bg-page) 100%)",
          paddingTop: "3.5rem",
          paddingBottom: "3rem",
          borderBottom: "1px solid var(--border-light)",
        }}
      >
        <div className="container">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "3rem",
              alignItems: "center",
            }}
          >
            {/* Left Column: Heading & CTAs */}
            <div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.35rem 0.85rem",
                  borderRadius: "var(--radius-full)",
                  background: "var(--primary-100)",
                  color: "var(--primary-800)",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  marginBottom: "1.25rem",
                }}
              >
                <Zap size={15} style={{ color: "var(--primary-600)" }} />
                <span>{t("hero.tagline")}</span>
              </div>

              <h1
                style={{
                  fontSize: "clamp(2rem, 4vw, 3.25rem)",
                  fontWeight: 800,
                  lineHeight: 1.15,
                  letterSpacing: "-0.03em",
                  color: "var(--text-main)",
                  marginBottom: "1.25rem",
                }}
              >
                {t("hero.title")}
              </h1>

              <p
                style={{
                  fontSize: "1.125rem",
                  color: "var(--text-secondary)",
                  lineHeight: 1.6,
                  marginBottom: "2rem",
                }}
              >
                {t("hero.subtitle")}
              </p>

              <div
                style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginBottom: "2.5rem" }}
              >
                <Link to="/doctors" className="btn btn-primary btn-lg">
                  <Calendar size={20} />
                  <span>{t("hero.bookNow")}</span>
                </Link>
                <Link to="/packages" className="btn btn-secondary btn-lg">
                  <ShieldCheck size={20} />
                  <span>{t("hero.viewDoctors")}</span>
                </Link>
              </div>

              {/* Live Trust Badges */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "1rem",
                  paddingTop: "1.5rem",
                  borderTop: "1px solid var(--border-medium)",
                }}
              >
                <div>
                  <div
                    style={{ fontSize: "1.375rem", fontWeight: 800, color: "var(--primary-600)" }}
                  >
                    250K+
                  </div>
                  <div
                    style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}
                  >
                    Patients Healed
                  </div>
                </div>
                <div>
                  <div
                    style={{ fontSize: "1.375rem", fontWeight: 800, color: "var(--primary-600)" }}
                  >
                    50+
                  </div>
                  <div
                    style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}
                  >
                    Super Specialists
                  </div>
                </div>
                <div>
                  <div
                    style={{ fontSize: "1.375rem", fontWeight: 800, color: "var(--primary-600)" }}
                  >
                    &lt; 15 Min
                  </div>
                  <div
                    style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}
                  >
                    Average OPD Wait
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Visual Hero Banner */}
            <div style={{ position: "relative", textAlign: "center" }}>
              <div
                style={{
                  position: "relative",
                  borderRadius: "var(--radius-xl)",
                  overflow: "hidden",
                  boxShadow: "var(--shadow-xl)",
                  border: "4px solid #ffffff",
                  background: "linear-gradient(135deg, #10b981 0%, #047857 100%)",
                }}
              >
                <img
                  src="/assets/BannerImg.png"
                  alt="MediCare 360 Hospital Facility and Chief Physicians"
                  style={{ width: "100%", height: "auto", objectFit: "cover" }}
                  onError={(e) => {
                    // Fallback to placeholder if not loaded yet
                    (e.target as HTMLImageElement).src = "/logo.png";
                  }}
                />
              </div>

              {/* Floating Live Badge */}
              <div
                style={{
                  position: "absolute",
                  bottom: "-1rem",
                  left: "1.5rem",
                  background: "var(--bg-surface-elevated)",
                  padding: "0.75rem 1.25rem",
                  borderRadius: "var(--radius-lg)",
                  boxShadow: "var(--shadow-lg)",
                  border: "1px solid var(--border-light)",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    borderRadius: "50%",
                    background: "#10b981",
                    boxShadow: "0 0 10px #10b981",
                  }}
                />
                <div>
                  <div
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: "var(--primary-600)",
                      textTransform: "uppercase",
                    }}
                  >
                    Live OPD Mesh Active
                  </div>
                  <div style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--text-main)" }}>
                    Real-Time Queue Sync Active
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Centers of Excellence (Departments) */}
      <section className="container">
        <div style={{ textAlign: "center", maxWidth: "680px", margin: "0 auto 3rem auto" }}>
          <h2
            style={{
              fontSize: "2rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.75rem",
            }}
          >
            {t("departments.title")}
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "1rem" }}>
            {t("departments.subtitle")}
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "1.5rem",
          }}
        >
          {departments.map((dept) => (
            <Link
              key={dept.slug}
              to={`/doctors?dept=${dept.slug}`}
              className="card card-interactive"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                textDecoration: "none",
              }}
            >
              <div
                style={{
                  width: "52px",
                  height: "52px",
                  borderRadius: "var(--radius-md)",
                  background: "var(--primary-50)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.75rem",
                }}
              >
                {dept.icon}
              </div>
              <div>
                <h3
                  style={{
                    fontSize: "1.125rem",
                    fontWeight: 700,
                    color: "var(--text-main)",
                    marginBottom: "0.25rem",
                  }}
                >
                  {dept.name}
                </h3>
                <p
                  style={{ fontSize: "0.875rem", color: "var(--text-secondary)", lineHeight: 1.5 }}
                >
                  {dept.desc}
                </p>
              </div>
              <div
                style={{
                  marginTop: "auto",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  color: "var(--primary-600)",
                  fontWeight: 600,
                  fontSize: "0.875rem",
                }}
              >
                <span>Explore Doctors</span>
                <ArrowRight size={15} />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Featured Senior Doctors */}
      <section
        style={{
          background: "var(--bg-surface-subtle)",
          paddingTop: "4.5rem",
          paddingBottom: "4.5rem",
          borderTop: "1px solid var(--border-light)",
          borderBottom: "1px solid var(--border-light)",
        }}
      >
        <div className="container">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              marginBottom: "3rem",
              flexWrap: "wrap",
              gap: "1rem",
            }}
          >
            <div>
              <h2
                style={{
                  fontSize: "2rem",
                  fontWeight: 800,
                  color: "var(--text-main)",
                  marginBottom: "0.5rem",
                }}
              >
                {t("doctors.title")}
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "1rem" }}>
                {t("doctors.subtitle")}
              </p>
            </div>
            <Link to="/doctors" className="btn btn-outline">
              <span>View All 30+ Specialists</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "1.75rem",
            }}
          >
            {featuredDoctors.map((doc, idx) => (
              <div
                key={idx}
                className="card"
                style={{ padding: "1.25rem", display: "flex", flexDirection: "column" }}
              >
                <div
                  style={{
                    position: "relative",
                    borderRadius: "var(--radius-md)",
                    overflow: "hidden",
                    marginBottom: "1rem",
                    backgroundColor: "var(--primary-100)",
                    aspectRatio: "1/1",
                  }}
                >
                  <img
                    src={doc.img}
                    alt={doc.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "/seed-images/D1.png";
                    }}
                  />
                  <span
                    className="badge badge-success"
                    style={{ position: "absolute", top: "0.75rem", right: "0.75rem" }}
                  >
                    ★ {doc.rating}
                  </span>
                </div>

                <h3
                  style={{
                    fontSize: "1.0625rem",
                    fontWeight: 700,
                    color: "var(--text-main)",
                    marginBottom: "0.25rem",
                  }}
                >
                  {doc.name}
                </h3>
                <div
                  style={{
                    fontSize: "0.8125rem",
                    color: "var(--primary-700)",
                    fontWeight: 600,
                    marginBottom: "0.25rem",
                  }}
                >
                  {doc.dept}
                </div>
                <div
                  style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "1rem" }}
                >
                  {doc.qual} • {doc.exp}
                </div>

                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: "0.75rem",
                    borderTop: "1px solid var(--border-light)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <span
                      style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "block" }}
                    >
                      Fee
                    </span>
                    <span
                      style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--text-main)" }}
                    >
                      {doc.fee}
                    </span>
                  </div>
                  <Link to="/doctors" className="btn btn-primary btn-sm">
                    Book Slot
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Health Checkup Packages */}
      <section className="container">
        <div style={{ textAlign: "center", maxWidth: "680px", margin: "0 auto 3rem auto" }}>
          <h2
            style={{
              fontSize: "2rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.75rem",
            }}
          >
            Curated Health Screening Packages
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "1rem" }}>
            Preventive healthcare packages designed for early detection, comprehensive wellness, and
            complete peace of mind.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "2rem",
          }}
        >
          {packages.map((pkg, i) => (
            <div
              key={i}
              className="card"
              style={{
                position: "relative",
                display: "flex",
                flexDirection: "column",
                border: pkg.popular
                  ? "2px solid var(--primary-600)"
                  : "1px solid var(--border-light)",
                boxShadow: pkg.popular ? "var(--shadow-xl)" : "var(--shadow-sm)",
              }}
            >
              {pkg.popular && (
                <div
                  style={{
                    position: "absolute",
                    top: "-0.85rem",
                    left: "50%",
                    transform: "translateX(-50%)",
                    background: "var(--primary-600)",
                    color: "#ffffff",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    padding: "0.25rem 0.85rem",
                    borderRadius: "var(--radius-full)",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  Most Recommended
                </div>
              )}

              <h3
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 700,
                  color: "var(--text-main)",
                  marginBottom: "0.75rem",
                }}
              >
                {pkg.name}
              </h3>

              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: "0.5rem",
                  marginBottom: "0.5rem",
                }}
              >
                <span style={{ fontSize: "2rem", fontWeight: 800, color: "var(--text-main)" }}>
                  {pkg.price}
                </span>
                <span
                  style={{
                    fontSize: "1rem",
                    color: "var(--text-muted)",
                    textDecoration: "line-through",
                  }}
                >
                  {pkg.originalPrice}
                </span>
              </div>

              <div
                style={{
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  color: "var(--primary-600)",
                  marginBottom: "1.5rem",
                }}
              >
                Includes {pkg.testsCount}
              </div>

              <ul
                style={{
                  listStyle: "none",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.6rem",
                  marginBottom: "2rem",
                }}
              >
                {pkg.tests.map((test, idx) => (
                  <li
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      fontSize: "0.875rem",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <CheckCircle2
                      size={16}
                      style={{ color: "var(--primary-600)", flexShrink: 0 }}
                    />
                    <span>{test}</span>
                  </li>
                ))}
              </ul>

              <div style={{ marginTop: "auto" }}>
                <Link to="/packages" className="btn btn-primary" style={{ width: "100%" }}>
                  Book Package Now
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. How Live OPD Queue Works */}
      <section
        style={{
          background: "linear-gradient(135deg, #064e3b 0%, #065f46 100%)",
          color: "#ffffff",
          paddingTop: "4.5rem",
          paddingBottom: "4.5rem",
        }}
      >
        <div className="container">
          <div style={{ textAlign: "center", maxWidth: "680px", margin: "0 auto 3.5rem auto" }}>
            <span
              style={{
                display: "inline-block",
                padding: "0.25rem 0.75rem",
                background: "rgba(255, 255, 255, 0.15)",
                borderRadius: "var(--radius-full)",
                fontSize: "0.75rem",
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                marginBottom: "0.75rem",
              }}
            >
              Zero Waiting Room Chaos
            </span>
            <h2
              style={{
                fontSize: "2.25rem",
                fontWeight: 800,
                marginBottom: "1rem",
                color: "#ffffff",
              }}
            >
              How MediCare 360 Live Queue Works
            </h2>
            <p style={{ color: "#a7f3d0", fontSize: "1.0625rem" }}>
              Say goodbye to hours in crowded hospital waiting halls. Experience predictable,
              real-time healthcare.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "2rem",
            }}
          >
            {[
              {
                step: "01",
                title: "Book Confirmed Slot",
                desc: "Choose your doctor and preferred 30-min window with conflict-free instant reservation.",
              },
              {
                step: "02",
                title: "Smart Check-In",
                desc: "Check-in from home or the parking lot to receive your sequential digital OPD token.",
              },
              {
                step: "03",
                title: "Track Live on Phone",
                desc: "Watch the doctor's active token and rolling ETA adjust in real-time via WebSockets.",
              },
              {
                step: "04",
                title: "Consult Without Wait",
                desc: "Step straight into the consultation room when your mobile displays 'You are next'.",
              },
            ].map((item, idx) => (
              <div
                key={idx}
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  borderRadius: "var(--radius-lg)",
                  padding: "1.75rem",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
              >
                <div
                  style={{
                    fontSize: "2rem",
                    fontWeight: 800,
                    color: "#34d399",
                    marginBottom: "0.5rem",
                  }}
                >
                  {item.step}
                </div>
                <h3
                  style={{
                    fontSize: "1.125rem",
                    fontWeight: 700,
                    marginBottom: "0.5rem",
                    color: "#ffffff",
                  }}
                >
                  {item.title}
                </h3>
                <p style={{ fontSize: "0.875rem", color: "#d1fae5", lineHeight: 1.5 }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. FAQ Accordion */}
      <section className="container">
        <div style={{ textAlign: "center", maxWidth: "680px", margin: "0 auto 3rem auto" }}>
          <h2
            style={{
              fontSize: "2rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.75rem",
            }}
          >
            Frequently Asked Questions
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "1rem" }}>
            Everything you need to know about our digital appointments, OPD queues, and medical
            records.
          </p>
        </div>

        <div
          style={{
            maxWidth: "780px",
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
          }}
        >
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="card"
                style={{
                  padding: "1.25rem 1.5rem",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
                onClick={() => setOpenFaq(isOpen ? null : idx)}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1rem",
                  }}
                >
                  <h3 style={{ fontSize: "1.0625rem", fontWeight: 600, color: "var(--text-main)" }}>
                    {faq.q}
                  </h3>
                  <div style={{ color: "var(--primary-600)" }}>
                    {isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </div>
                </div>
                {isOpen && (
                  <p
                    style={{
                      marginTop: "1rem",
                      fontSize: "0.9375rem",
                      color: "var(--text-secondary)",
                      lineHeight: 1.6,
                      borderTop: "1px solid var(--border-light)",
                      paddingTop: "0.75rem",
                    }}
                  >
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

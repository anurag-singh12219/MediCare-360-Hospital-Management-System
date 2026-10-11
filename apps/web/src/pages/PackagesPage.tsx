import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/client.js";
import { ShieldCheck, CheckCircle2, ArrowRight } from "lucide-react";

interface HealthPackage {
  id: string;
  name: string;
  description: string;
  price: number;
  tests: string[];
  isActive: boolean;
}

export const PackagesPage: React.FC = () => {
  const [packages, setPackages] = useState<HealthPackage[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchPackages = async () => {
      try {
        const res = await apiClient.get("/packages");
        if (res.data?.success) {
          setPackages(res.data.data.packages || []);
        }
      } catch (err) {
        console.error("Failed to fetch packages", err);
      } finally {
        setIsLoading(false);
      }
    };
    void fetchPackages();
  }, []);

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container">
        <div style={{ maxWidth: "680px", marginBottom: "3rem" }}>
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
              marginBottom: "1rem",
            }}
          >
            <ShieldCheck size={16} />
            <span>Preventive Healthcare Packages</span>
          </div>
          <h1
            style={{
              fontSize: "2.25rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.5rem",
            }}
          >
            Comprehensive Health Checkups
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "1.0625rem" }}>
            Curated diagnostic health screenings for individuals and families with accurate
            NABL-certified laboratory tests.
          </p>
        </div>

        {isLoading ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "2rem",
            }}
          >
            {[1, 2, 3].map((n) => (
              <div key={n} className="card" style={{ height: "350px" }}>
                <div
                  className="skeleton"
                  style={{ width: "60%", height: "24px", marginBottom: "1rem" }}
                />
                <div
                  className="skeleton"
                  style={{ width: "40%", height: "32px", marginBottom: "1.5rem" }}
                />
                <div className="skeleton" style={{ width: "100%", height: "120px" }} />
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "2rem",
            }}
          >
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="card"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "2rem 1.75rem",
                }}
              >
                <h2
                  style={{
                    fontSize: "1.25rem",
                    fontWeight: 800,
                    color: "var(--text-main)",
                    marginBottom: "0.5rem",
                  }}
                >
                  {pkg.name}
                </h2>
                <p
                  style={{
                    fontSize: "0.875rem",
                    color: "var(--text-secondary)",
                    marginBottom: "1.25rem",
                    lineHeight: 1.5,
                  }}
                >
                  {pkg.description}
                </p>

                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "0.5rem",
                    marginBottom: "1.25rem",
                  }}
                >
                  <span style={{ fontSize: "2rem", fontWeight: 800, color: "var(--text-main)" }}>
                    ₹{pkg.price}
                  </span>
                  <span
                    style={{ fontSize: "0.8125rem", color: "var(--primary-700)", fontWeight: 600 }}
                  >
                    All-inclusive
                  </span>
                </div>

                <div style={{ marginBottom: "1.75rem", flex: 1 }}>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "var(--text-main)",
                      marginBottom: "0.75rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    Included Lab Tests ({pkg.tests?.length || 0}):
                  </div>
                  <ul
                    style={{
                      listStyle: "none",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.5rem",
                    }}
                  >
                    {pkg.tests?.map((t, i) => (
                      <li
                        key={i}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          fontSize: "0.875rem",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <CheckCircle2
                          size={15}
                          style={{ color: "var(--primary-600)", flexShrink: 0 }}
                        />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ marginTop: "auto" }}>
                  <Link to="/doctors" className="btn btn-primary" style={{ width: "100%" }}>
                    <span>Book Package with Doctor</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

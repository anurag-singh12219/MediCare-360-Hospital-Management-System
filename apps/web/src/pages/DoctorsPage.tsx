import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiClient } from "../api/client.js";
import { Search, Filter, Stethoscope, Calendar, ShieldCheck } from "lucide-react";

interface Doctor {
  id: string;
  specialization: string;
  qualifications: string;
  experienceYears: number;
  consultationFee: number;
  bio?: string;
  department?: {
    id: string;
    name: string;
    slug: string;
  };
  user?: {
    fullName: string;
    email: string;
  };
}

export const DoctorsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDept = searchParams.get("dept") || "";

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string; slug: string }>>(
    []
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDeptSlug, setSelectedDeptSlug] = useState(initialDept);
  const [isLoading, setIsLoading] = useState(true);

  // Load departments
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const res = await apiClient.get("/departments");
        if (res.data?.success) {
          setDepartments(res.data.data.departments || []);
        }
      } catch (err) {
        console.error("Failed to fetch departments", err);
      }
    };
    void fetchDepartments();
  }, []);

  // Fetch doctors
  useEffect(() => {
    const fetchDoctors = async () => {
      setIsLoading(true);
      try {
        const params: Record<string, string> = { limit: "50" };
        if (searchQuery.trim()) {
          params.search = searchQuery.trim();
        }
        if (selectedDeptSlug) {
          const deptObj = departments.find((d) => d.slug === selectedDeptSlug);
          if (deptObj) {
            params.departmentId = deptObj.id;
          }
        }

        const res = await apiClient.get("/doctors", { params });
        if (res.data?.success) {
          setDoctors(res.data.data.doctors || []);
        }
      } catch (err) {
        console.error("Failed to fetch doctors", err);
      } finally {
        setIsLoading(false);
      }
    };

    const timer = setTimeout(() => {
      void fetchDoctors();
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery, selectedDeptSlug, departments]);

  const handleDeptSelect = (slug: string) => {
    setSelectedDeptSlug(slug);
    if (slug) {
      setSearchParams({ dept: slug });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="container">
        {/* Title Header */}
        <div style={{ marginBottom: "2.5rem" }}>
          <h1
            style={{
              fontSize: "2.25rem",
              fontWeight: 800,
              color: "var(--text-main)",
              marginBottom: "0.5rem",
            }}
          >
            Find & Book Medical Specialists
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "1.0625rem" }}>
            Select verified senior consultants, view real-time slot availability, and reserve your
            OPD consultation.
          </p>
        </div>

        {/* Filter and Search Bar */}
        <div
          className="card"
          style={{
            padding: "1.25rem",
            marginBottom: "2.5rem",
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
          }}
        >
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: "260px", position: "relative" }}>
              <input
                type="text"
                className="form-input"
                placeholder="Search by doctor name or specialization..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: "2.5rem" }}
              />
              <Search
                size={18}
                style={{
                  position: "absolute",
                  left: "0.85rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                }}
              />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Filter size={18} style={{ color: "var(--primary-600)" }} />
              <select
                className="form-select"
                value={selectedDeptSlug}
                onChange={(e) => handleDeptSelect(e.target.value)}
                style={{ minWidth: "180px" }}
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.slug}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Department Badges */}
          <div
            style={{ display: "flex", gap: "0.5rem", overflowX: "auto", paddingBottom: "0.25rem" }}
          >
            <button
              onClick={() => handleDeptSelect("")}
              className={`badge ${!selectedDeptSlug ? "badge-success" : "badge-info"}`}
              style={{ cursor: "pointer", padding: "0.35rem 0.75rem" }}
            >
              All Specialties
            </button>
            {departments.map((d) => (
              <button
                key={d.id}
                onClick={() => handleDeptSelect(d.slug)}
                className={`badge ${selectedDeptSlug === d.slug ? "badge-success" : "badge-info"}`}
                style={{ cursor: "pointer", padding: "0.35rem 0.75rem" }}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>

        {/* Doctor Grid */}
        {isLoading ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "1.75rem",
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="card" style={{ height: "300px" }}>
                <div
                  className="skeleton"
                  style={{ width: "100%", height: "160px", marginBottom: "1rem" }}
                />
                <div
                  className="skeleton"
                  style={{ width: "70%", height: "20px", marginBottom: "0.5rem" }}
                />
                <div className="skeleton" style={{ width: "40%", height: "16px" }} />
              </div>
            ))}
          </div>
        ) : doctors.length === 0 ? (
          <div className="card" style={{ textAlign: "center", padding: "3.5rem 1.5rem" }}>
            <Stethoscope
              size={48}
              style={{ color: "var(--text-muted)", margin: "0 auto 1rem auto" }}
            />
            <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "0.5rem" }}>
              No Doctors Found
            </h3>
            <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
              No physicians match your filter. Try searching for a different name or specialty.
            </p>
            <button
              onClick={() => {
                setSearchQuery("");
                handleDeptSelect("");
              }}
              className="btn btn-outline"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
              gap: "2rem",
            }}
          >
            {doctors.map((doc, idx) => {
              const avatarIndex = (idx % 12) + 1;
              const avatarSrc = `/seed-images/D${avatarIndex}.png`;
              const docName = doc.user?.fullName || "Senior Consultant";
              const deptName = doc.department?.name || doc.specialization;

              return (
                <div
                  key={doc.id}
                  className="card card-interactive"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: "1.5rem",
                  }}
                >
                  <div style={{ display: "flex", gap: "1.25rem", marginBottom: "1.25rem" }}>
                    <div
                      style={{
                        width: "88px",
                        height: "88px",
                        borderRadius: "var(--radius-md)",
                        overflow: "hidden",
                        backgroundColor: "var(--primary-100)",
                        flexShrink: 0,
                      }}
                    >
                      <img
                        src={avatarSrc}
                        alt={docName}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = "/seed-images/D1.png";
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.35rem",
                          marginBottom: "0.2rem",
                        }}
                      >
                        <ShieldCheck size={16} style={{ color: "var(--primary-600)" }} />
                        <span
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "var(--primary-600)",
                            textTransform: "uppercase",
                          }}
                        >
                          Verified
                        </span>
                      </div>
                      <h2
                        style={{
                          fontSize: "1.125rem",
                          fontWeight: 700,
                          color: "var(--text-main)",
                          lineHeight: 1.3,
                          marginBottom: "0.25rem",
                        }}
                      >
                        {docName}
                      </h2>
                      <div
                        style={{
                          fontSize: "0.8125rem",
                          fontWeight: 600,
                          color: "var(--primary-700)",
                        }}
                      >
                        {deptName}
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        {doc.qualifications}
                      </div>
                    </div>
                  </div>

                  {doc.bio && (
                    <p
                      style={{
                        fontSize: "0.8125rem",
                        color: "var(--text-secondary)",
                        lineHeight: 1.5,
                        marginBottom: "1rem",
                      }}
                    >
                      {doc.bio.length > 110 ? `${doc.bio.substring(0, 110)}...` : doc.bio}
                    </p>
                  )}

                  <div
                    style={{
                      marginTop: "auto",
                      paddingTop: "1rem",
                      borderTop: "1px solid var(--border-light)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--text-muted)",
                          display: "block",
                        }}
                      >
                        OPD Consultation
                      </span>
                      <span
                        style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--text-main)" }}
                      >
                        ₹{doc.consultationFee}
                      </span>
                    </div>

                    <Link
                      to={`/doctors/${doc.id}`}
                      className="btn btn-primary"
                      style={{ padding: "0.55rem 1.15rem" }}
                    >
                      <Calendar size={16} />
                      <span>Pick Slot</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

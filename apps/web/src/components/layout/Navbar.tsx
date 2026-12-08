import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Activity,
  PhoneCall,
  Calendar,
  Clock,
  FileText,
  User as UserIcon,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Globe,
  Stethoscope,
  ShieldCheck,
  ShieldAlert,
  Users,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.js";

export const Navbar: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem("medicare_theme");
    let isDark = false;
    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
      isDark = true;
    } else if (savedTheme === "light") {
      document.documentElement.classList.remove("dark");
      isDark = false;
    } else {
      isDark = document.documentElement.classList.contains("dark");
    }
    setIsDarkMode(isDark);
  }, []);

  const toggleDarkMode = () => {
    if (document.documentElement.classList.contains("dark")) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("medicare_theme", "light");
      setIsDarkMode(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("medicare_theme", "dark");
      setIsDarkMode(true);
    }
  };

  const toggleLanguage = () => {
    const nextLang = i18n.language === "en" ? "hi" : "en";
    void i18n.changeLanguage(nextLang);
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const isActive = (path: string) => location.pathname === path;

  const getShortDisplayName = (fullName?: string): string => {
    if (!fullName) return "Profile";
    const parts = fullName.trim().split(/\s+/);
    if (parts[0]?.toLowerCase() === "dr." && parts[1]) {
      return `${parts[0]} ${parts[1]}`;
    }
    return parts[0] || "Profile";
  };

  type NavItem = {
    to: string;
    label: string;
    icon: React.ReactNode;
    isStaff?: boolean;
    badge?: string;
  };

  const getNavItems = (): NavItem[] => {
    if (!isAuthenticated || user?.role === "PATIENT") {
      const patientItems: NavItem[] = [
        { to: "/doctors", label: t("nav.doctors"), icon: <Stethoscope size={16} /> },
        { to: "/packages", label: t("nav.packages"), icon: <ShieldCheck size={16} /> },
        {
          to: "/triage",
          label: "AI Triage",
          icon: <Sparkles size={16} color="#059669" />,
          badge: "Smart",
        },
      ];
      if (isAuthenticated) {
        patientItems.push(
          {
            to: "/portal/appointments",
            label: t("nav.myAppointments"),
            icon: <Calendar size={16} />,
          },
          { to: "/portal/queue", label: t("nav.liveQueue"), icon: <Clock size={16} /> },
          { to: "/portal/timeline", label: t("nav.timeline"), icon: <FileText size={16} /> }
        );
      }
      return patientItems;
    }

    if (user?.role === "DOCTOR") {
      return [
        {
          to: "/portal/doctor",
          label: "Doctor OPD",
          icon: <Stethoscope size={16} />,
          isStaff: true,
        },
        { to: "/portal/queue", label: t("nav.liveQueue"), icon: <Clock size={16} /> },
        { to: "/doctors", label: t("nav.doctors"), icon: <Stethoscope size={16} /> },
      ];
    }

    if (user?.role === "RECEPTIONIST") {
      return [
        { to: "/portal/reception", label: "Reception", icon: <Users size={16} />, isStaff: true },
        { to: "/portal/queue", label: t("nav.liveQueue"), icon: <Clock size={16} /> },
        { to: "/doctors", label: t("nav.doctors"), icon: <Stethoscope size={16} /> },
      ];
    }

    // ADMIN
    return [
      { to: "/portal/admin", label: "Admin", icon: <ShieldAlert size={16} />, isStaff: true },
      { to: "/portal/doctor", label: "Doctor OPD", icon: <Stethoscope size={16} />, isStaff: true },
      { to: "/portal/reception", label: "Reception", icon: <Users size={16} />, isStaff: true },
      { to: "/portal/queue", label: t("nav.liveQueue"), icon: <Clock size={16} /> },
      { to: "/doctors", label: t("nav.doctors"), icon: <Stethoscope size={16} /> },
    ];
  };

  const navItems = getNavItems();

  const navLinkStyle = (active: boolean, isStaff = false): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: "0.375rem",
    padding: "0.45rem 0.7rem",
    borderRadius: "var(--radius-md)",
    fontWeight: isStaff ? 700 : 600,
    fontSize: "0.875rem",
    whiteSpace: "nowrap",
    flexShrink: 0,
    color: active ? "var(--primary-500)" : isStaff ? "var(--primary-600)" : "var(--text-secondary)",
    background: active ? "rgba(16, 185, 129, 0.12)" : "transparent",
    transition: "background 0.15s ease, color 0.15s ease",
  });

  return (
    <header className="navbar-glass">
      {/* Top Emergency Hotline Strip */}
      <div
        style={{
          background: "linear-gradient(90deg, #064e3b 0%, #047857 100%)",
          color: "#ffffff",
          fontSize: "0.8125rem",
          fontWeight: 600,
          padding: "0.35rem 0",
        }}
      >
        <div
          className="container"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <PhoneCall size={14} style={{ color: "#34d399" }} />
            <span>{t("nav.emergency")}</span>
            <span style={{ opacity: 0.7 }}>• NABH & JCI Accredited Medical Center</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <button
              onClick={toggleLanguage}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.25rem",
                color: "#ffffff",
                background: "rgba(255, 255, 255, 0.15)",
                padding: "0.15rem 0.5rem",
                borderRadius: "4px",
                fontSize: "0.75rem",
              }}
              title="Toggle Language (English / हिन्दी)"
            >
              <Globe size={13} />
              <span>{i18n.language === "en" ? "हिन्दी" : "English"}</span>
            </button>
            <button
              onClick={toggleDarkMode}
              style={{ color: "#ffffff", display: "flex", alignItems: "center" }}
              title="Toggle Dark Mode"
              aria-label="Toggle Dark Mode"
            >
              {isDarkMode ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="container" style={{ padding: "0.75rem 1.25rem" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          {/* Brand Logo */}
          <Link
            to="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.625rem",
              textDecoration: "none",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                boxShadow: "0 2px 8px rgba(5, 150, 105, 0.3)",
                flexShrink: 0,
              }}
            >
              <Activity size={24} />
            </div>
            <div style={{ whiteSpace: "nowrap" }}>
              <span
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  color: "var(--primary-700)",
                  display: "block",
                  lineHeight: 1.1,
                }}
              >
                MediCare <span style={{ color: "var(--text-main)" }}>360</span>
              </span>
              <span
                style={{
                  fontSize: "0.65rem",
                  fontWeight: 600,
                  color: "var(--text-muted)",
                  letterSpacing: "0.05em",
                  textTransform: "uppercase",
                  display: "block",
                }}
              >
                Super Specialty Hospital
              </span>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav
            style={{
              display: "none",
              alignItems: "center",
              gap: "0.25rem",
              flex: 1,
              minWidth: 0,
              justifyContent: "center",
            }}
            className="desktop-nav"
          >
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                style={navLinkStyle(isActive(item.to), item.isStaff)}
              >
                <span style={{ display: "inline-flex", flexShrink: 0 }}>{item.icon}</span>
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    style={{
                      fontSize: "0.625rem",
                      fontWeight: 800,
                      padding: "0.1rem 0.35rem",
                      borderRadius: "999px",
                      background: "rgba(5, 150, 105, 0.15)",
                      color: "#059669",
                      textTransform: "uppercase",
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          {/* Desktop Right Auth Actions */}
          <div
            style={{ display: "none", alignItems: "center", gap: "0.625rem", flexShrink: 0 }}
            className="desktop-actions"
          >
            {isAuthenticated ? (
              <div style={{ display: "flex", alignItems: "center", gap: "0.625rem" }}>
                <Link
                  to="/portal/profile"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.45rem",
                    padding: "0.4rem 0.8rem",
                    borderRadius: "var(--radius-full)",
                    background: "var(--bg-surface-subtle)",
                    fontWeight: 600,
                    fontSize: "0.85rem",
                    color: "var(--text-main)",
                    whiteSpace: "nowrap",
                  }}
                >
                  <UserIcon size={15} style={{ color: "var(--primary-600)", flexShrink: 0 }} />
                  <span>{getShortDisplayName(user?.fullName)}</span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="btn btn-secondary btn-sm"
                  style={{ whiteSpace: "nowrap" }}
                  title="Sign Out"
                >
                  <LogOut size={15} />
                  <span>{t("nav.logout")}</span>
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: "0.625rem" }}>
                <Link
                  to="/login"
                  className="btn btn-secondary btn-sm"
                  style={{ whiteSpace: "nowrap" }}
                >
                  {t("nav.login")}
                </Link>
                <Link
                  to="/register"
                  className="btn btn-primary btn-sm"
                  style={{ whiteSpace: "nowrap" }}
                >
                  {t("nav.register")}
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger Toggle */}
          <div style={{ display: "flex", alignItems: "center" }} className="mobile-toggle">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              style={{ padding: "0.5rem", color: "var(--text-main)" }}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div
            style={{
              paddingTop: "1rem",
              paddingBottom: "1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
              borderTop: "1px solid var(--border-light)",
              marginTop: "0.75rem",
            }}
          >
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  padding: "0.5rem 0",
                  fontWeight: item.isStaff ? 700 : 600,
                  color: item.isStaff ? "var(--primary-600)" : "var(--text-main)",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            ))}
            {isAuthenticated ? (
              <>
                <Link
                  to="/portal/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ padding: "0.5rem 0", fontWeight: 600, color: "var(--text-main)" }}
                >
                  Profile & Settings
                </Link>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogout();
                  }}
                  className="btn btn-danger btn-sm"
                  style={{ width: "100%", marginTop: "0.5rem" }}
                >
                  {t("nav.logout")}
                </button>
              </>
            ) : (
              <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                >
                  {t("nav.login")}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                >
                  {t("nav.register")}
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        @media (min-width: 1120px) {
          .desktop-nav { display: flex !important; }
          .desktop-actions { display: flex !important; }
          .mobile-toggle { display: none !important; }
        }
      `}</style>
    </header>
  );
};

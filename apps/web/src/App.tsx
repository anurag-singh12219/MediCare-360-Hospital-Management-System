import React from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./i18n/index.js";
import { AuthProvider } from "./context/AuthContext.js";
import { SocketProvider } from "./context/SocketContext.js";
import { Navbar } from "./components/layout/Navbar.js";
import { Footer } from "./components/layout/Footer.js";
import { ErrorBoundary } from "./components/common/ErrorBoundary.js";
import { ProtectedRoute } from "./components/common/ProtectedRoute.js";

import { Suspense, lazy } from "react";

// Lazy-loaded route pages for bundle optimization & code splitting
const LandingPage = lazy(() =>
  import("./pages/LandingPage.js").then((m) => ({ default: m.LandingPage }))
);
const DoctorsPage = lazy(() =>
  import("./pages/DoctorsPage.js").then((m) => ({ default: m.DoctorsPage }))
);
const DoctorDetailPage = lazy(() =>
  import("./pages/DoctorDetailPage.js").then((m) => ({ default: m.DoctorDetailPage }))
);
const PackagesPage = lazy(() =>
  import("./pages/PackagesPage.js").then((m) => ({ default: m.PackagesPage }))
);
const LoginPage = lazy(() =>
  import("./pages/LoginPage.js").then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import("./pages/RegisterPage.js").then((m) => ({ default: m.RegisterPage }))
);
const BookingPage = lazy(() =>
  import("./pages/BookingPage.js").then((m) => ({ default: m.BookingPage }))
);
const MyAppointmentsPage = lazy(() =>
  import("./pages/portal/MyAppointmentsPage.js").then((m) => ({ default: m.MyAppointmentsPage }))
);
const LiveQueuePage = lazy(() =>
  import("./pages/portal/LiveQueuePage.js").then((m) => ({ default: m.LiveQueuePage }))
);
const MedicalTimelinePage = lazy(() =>
  import("./pages/portal/MedicalTimelinePage.js").then((m) => ({ default: m.MedicalTimelinePage }))
);
const ProfilePage = lazy(() =>
  import("./pages/portal/ProfilePage.js").then((m) => ({ default: m.ProfilePage }))
);
const DoctorWorkspacePage = lazy(() =>
  import("./pages/portal/DoctorWorkspacePage.js").then((m) => ({ default: m.DoctorWorkspacePage }))
);
const ReceptionDeskPage = lazy(() =>
  import("./pages/portal/ReceptionDeskPage.js").then((m) => ({ default: m.ReceptionDeskPage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/portal/AdminDashboardPage.js").then((m) => ({ default: m.AdminDashboardPage }))
);
const LobbyDisplayPage = lazy(() =>
  import("./pages/LobbyDisplayPage.js").then((m) => ({ default: m.LobbyDisplayPage }))
);
const TriagePage = lazy(() =>
  import("./pages/TriagePage.js").then((m) => ({ default: m.TriagePage }))
);
const TeleconsultPage = lazy(() =>
  import("./pages/TeleconsultPage.js").then((m) => ({ default: m.TeleconsultPage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage.js").then((m) => ({ default: m.NotFoundPage }))
);

const PageLoadingFallback: React.FC = () => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      minHeight: "50vh",
      gap: "1rem",
    }}
  >
    <div
      style={{
        width: "40px",
        height: "40px",
        border: "3px solid #e2e8f0",
        borderTop: "3px solid #0284c7",
        borderRadius: "50%",
        animation: "spin 0.8s linear infinite",
      }}
    />
    <span style={{ fontSize: "0.875rem", color: "#64748b", fontWeight: 500 }}>
      Loading MediCare 360 Workspace...
    </span>
    <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 60 * 1000,
    },
  },
});

const AppLayout: React.FC = () => {
  const location = useLocation();
  const isDisplayKiosk = location.pathname.startsWith("/display");
  const isTeleconsult = location.pathname.startsWith("/teleconsult");

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      {!isDisplayKiosk && <Navbar />}
      <main style={{ flex: 1 }}>
        <Suspense fallback={<PageLoadingFallback />}>
          <Routes>
            {/* Public Patient & Information Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/doctors" element={<DoctorsPage />} />
            <Route path="/doctors/:id" element={<DoctorDetailPage />} />
            <Route path="/packages" element={<PackagesPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/triage" element={<TriagePage />} />
            <Route path="/queue/:appointmentId" element={<LiveQueuePage />} />

            {/* Big-Screen Lobby Presentation Routes */}
            <Route path="/display" element={<LobbyDisplayPage />} />
            <Route path="/display/:departmentId" element={<LobbyDisplayPage />} />

            {/* Patient Portal Routes */}
            <Route
              path="/book"
              element={
                <ProtectedRoute>
                  <BookingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/appointments"
              element={
                <ProtectedRoute>
                  <MyAppointmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/queue"
              element={
                <ProtectedRoute>
                  <LiveQueuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/timeline"
              element={
                <ProtectedRoute>
                  <MedicalTimelinePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            {/* Phase 8: Clinical & Staff Portals */}
            <Route
              path="/portal/doctor"
              element={
                <ProtectedRoute allowedRoles={["DOCTOR", "ADMIN"]}>
                  <DoctorWorkspacePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/reception"
              element={
                <ProtectedRoute allowedRoles={["RECEPTIONIST", "ADMIN"]}>
                  <ReceptionDeskPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/admin"
              element={
                <ProtectedRoute allowedRoles={["ADMIN"]}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Phase 10: Teleconsultation Video Room */}
            <Route
              path="/teleconsult/:appointmentId"
              element={
                <ProtectedRoute>
                  <TeleconsultPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback & 404 */}
            <Route path="/404" element={<NotFoundPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </main>
      {!isDisplayKiosk && !isTeleconsult && <Footer />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <AppLayout />
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;

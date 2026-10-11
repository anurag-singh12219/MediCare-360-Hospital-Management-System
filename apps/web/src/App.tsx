import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./i18n/index.js";
import { AuthProvider } from "./context/AuthContext.js";
import { SocketProvider } from "./context/SocketContext.js";
import { Navbar } from "./components/layout/Navbar.js";
import { Footer } from "./components/layout/Footer.js";
import { ErrorBoundary } from "./components/common/ErrorBoundary.js";
import { ProtectedRoute } from "./components/common/ProtectedRoute.js";

// Pages
import { LandingPage } from "./pages/LandingPage.js";
import { DoctorsPage } from "./pages/DoctorsPage.js";
import { DoctorDetailPage } from "./pages/DoctorDetailPage.js";
import { PackagesPage } from "./pages/PackagesPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { RegisterPage } from "./pages/RegisterPage.js";
import { BookingPage } from "./pages/BookingPage.js";
import { MyAppointmentsPage } from "./pages/portal/MyAppointmentsPage.js";
import { LiveQueuePage } from "./pages/portal/LiveQueuePage.js";
import { MedicalTimelinePage } from "./pages/portal/MedicalTimelinePage.js";
import { ProfilePage } from "./pages/portal/ProfilePage.js";
import { NotFoundPage } from "./pages/NotFoundPage.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 60 * 1000,
    },
  },
});

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
                <Navbar />
                <main style={{ flex: 1 }}>
                  <Routes>
                    {/* Public Routes */}
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/doctors" element={<DoctorsPage />} />
                    <Route path="/doctors/:id" element={<DoctorDetailPage />} />
                    <Route path="/packages" element={<PackagesPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/queue/:appointmentId" element={<LiveQueuePage />} />

                    {/* Patient Protected Routes */}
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

                    {/* Fallback & 404 */}
                    <Route path="/404" element={<NotFoundPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </main>
                <Footer />
              </div>
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;

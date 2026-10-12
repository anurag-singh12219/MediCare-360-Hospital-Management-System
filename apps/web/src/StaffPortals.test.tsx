import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./context/AuthContext.js";
import { SocketProvider } from "./context/SocketContext.js";
import { ProtectedRoute } from "./components/common/ProtectedRoute.js";
import { LobbyDisplayPage } from "./pages/LobbyDisplayPage.js";
import { ReceptionDeskPage } from "./pages/portal/ReceptionDeskPage.js";
import { DoctorWorkspacePage } from "./pages/portal/DoctorWorkspacePage.js";
import { AdminDashboardPage } from "./pages/portal/AdminDashboardPage.js";

// Mock apiClient to prevent unhandled network requests in jsdom unit tests
vi.mock("./api/client.js", () => ({
  apiClient: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes("/doctors/me")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              doctor: {
                _id: "doc-1",
                specialization: "General Medicine",
                consultationFee: 800,
                slotDurationMin: 15,
                userId: { fullName: "Dr. Vikram Kapoor" },
              },
            },
          },
        });
      }
      if (url.includes("/queue/doctor/")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [],
          },
        });
      }
      if (url.includes("/queue/department/")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              department: { id: "opd", name: "General Medicine", slug: "general-medicine" },
              date: "2026-10-11",
              doctors: [
                {
                  doctorId: "doc-1",
                  doctorName: "Dr. Vikram Kapoor",
                  specialization: "General Physician",
                  currentServingToken: 104,
                  servingStatus: "IN_CONSULT",
                  nextTokens: [105, 106],
                  totalWaiting: 2,
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          success: true,
          data: {
            doctors: [],
            departments: [],
            appointments: [],
            beds: [],
            users: [],
            logs: [],
            medicines: [],
            settings: { clinicName: "MediCare 360", gstPercentage: 18 },
          },
        },
      });
    }),
    post: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
    put: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
    patch: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
  },
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>{ui}</BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

describe("Phase 8: Staff & Clinical Portals UI Components", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("ProtectedRoute enforces 403 Access Restricted screen for unauthorized roles", () => {
    localStorage.setItem(
      "medicare_user",
      JSON.stringify({
        id: "pat-1",
        email: "patient@test.com",
        fullName: "Test Patient",
        role: "PATIENT",
      })
    );
    localStorage.setItem("medicare_access_token", "fake-token");

    renderWithProviders(
      <ProtectedRoute allowedRoles={["ADMIN"]}>
        <div data-testid="admin-secret-content">Secret Admin Area</div>
      </ProtectedRoute>
    );

    expect(screen.getByText(/403 - Access Restricted/i)).toBeInTheDocument();
    expect(screen.queryByTestId("admin-secret-content")).not.toBeInTheDocument();
  });

  it("renders LobbyDisplayPage with NOW SERVING board and live clock", async () => {
    await act(async () => {
      renderWithProviders(<LobbyDisplayPage />);
    });

    expect(screen.getByText(/Live OPD Waiting Hall Monitor/i)).toBeInTheDocument();
    expect(screen.getAllByText(/NOW SERVING/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/NEXT IN LINE:/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Exit Kiosk Mode/i)).toBeInTheDocument();
  });

  it("renders ReceptionDeskPage with check-in, walk-in registration, and roster tabs", async () => {
    await act(async () => {
      renderWithProviders(<ReceptionDeskPage />);
    });

    expect(screen.getByText(/Reception OPD Desk/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Check-In Desk/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Walk-In Registration/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Doctor Roster/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Lobby Display/i)).toBeInTheDocument();
  });

  it("renders DoctorWorkspacePage with queue board and consultation tabs", async () => {
    await act(async () => {
      renderWithProviders(<DoctorWorkspacePage />);
    });

    expect(screen.getAllByText(/Queue/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Consultation/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Availability/i)).toBeInTheDocument();
    expect(screen.getByText(/OPD REVENUE/i)).toBeInTheDocument();
  });

  it("renders AdminDashboardPage with staff management, IPD beds, and compliance audit trail", async () => {
    await act(async () => {
      renderWithProviders(<AdminDashboardPage />);
    });

    expect(screen.getByText(/Hospital Administration Portal/i)).toBeInTheDocument();
    expect(screen.getByText(/Staff & Doctor Directory/i)).toBeInTheDocument();
    expect(screen.getAllByText(/IPD Bed Board/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Settings/i).length).toBeGreaterThan(0);
  });
});

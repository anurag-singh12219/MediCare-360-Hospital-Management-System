import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./context/AuthContext.js";
import { TriagePage } from "./pages/TriagePage.js";
import { AnalyticsDashboardTab } from "./components/admin/AnalyticsDashboardTab.js";

// Mock ResponsiveContainer from recharts to render smoothly in JSDOM
vi.mock("recharts", async () => {
  const original = await vi.importActual("recharts");
  return {
    ...original,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="responsive-container" style={{ width: 500, height: 300 }}>
        {children}
      </div>
    ),
  };
});

// Mock apiClient
vi.mock("./api/client.js", () => ({
  apiClient: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes("/analytics/overview")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              totalRevenue: 245000,
              totalAppointments: 120,
              completedAppointments: 95,
              completionRate: 79.2,
              cancelledAppointments: 15,
              noShowCount: 10,
              noShowRate: 8.3,
              avgWaitTimeMinutes: 12.5,
              avgConsultationTimeMinutes: 18.0,
            },
          },
        });
      }
      if (url.includes("/analytics/revenue-trends")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              { date: "2026-10-01", revenue: 25000, invoicesCount: 12 },
              { date: "2026-10-02", revenue: 32000, invoicesCount: 16 },
            ],
          },
        });
      }
      if (url.includes("/analytics/department-revenue")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                departmentId: "d1",
                departmentName: "Cardiology",
                revenue: 120000,
                appointmentCount: 45,
              },
            ],
          },
        });
      }
      if (url.includes("/analytics/status-distribution")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              { status: "COMPLETED", count: 95, percentage: 79.2 },
              { status: "CANCELLED", count: 15, percentage: 12.5 },
              { status: "NO_SHOW", count: 10, percentage: 8.3 },
            ],
          },
        });
      }
      if (url.includes("/analytics/peak-hours")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              { dayOfWeek: 1, hourOfDay: 10, appointmentCount: 15 },
              { dayOfWeek: 1, hourOfDay: 11, appointmentCount: 22 },
            ],
          },
        });
      }
      if (url.includes("/analytics/doctor-utilisation")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                doctorId: "doc-1",
                doctorName: "Dr. Arvind Sharma",
                specialization: "Cardiology",
                bookedCount: 40,
                completedCount: 35,
                availableSlots: 50,
                utilisationRate: 80,
              },
            ],
          },
        });
      }
      if (url.includes("/analytics/no-show-risk")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                appointmentId: "appt-99",
                patientName: "Aman Gupta",
                patientPhone: "+919876500000",
                doctorName: "Dr. Arvind Sharma",
                startAt: "2026-10-15T10:00:00.000Z",
                leadTimeHours: 120,
                isPaid: false,
                riskScore: 78,
                riskLevel: "HIGH",
                riskFactors: ["Unpaid booking", "Booked 5 days in advance"],
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    }),
    post: vi.fn().mockImplementation((url: string, body: { symptoms?: string }) => {
      if (url.includes("/triage/assess")) {
        if (body.symptoms?.toLowerCase().includes("chest pain")) {
          return Promise.resolve({
            data: {
              success: true,
              data: {
                isRedFlag: true,
                urgency: "EMERGENCY",
                suggestedDepartment: "Emergency Medicine",
                redFlagTrigger: "Cardiac Emergency",
                reasoning: "Your reported symptoms match an acute medical emergency.",
                followUpQuestions: ["Are you with someone who can assist you?"],
                emergencyContacts: {
                  nationalAmbulance: "108",
                  nationalEmergency: "112",
                  hospitalEmergency: "+91 11 2345 6789",
                },
                disclaimer: "EMERGENCY ALERT: Call 108 immediately.",
              },
            },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: {
              isRedFlag: false,
              urgency: "ROUTINE",
              suggestedDepartment: "Orthopedics",
              departmentSlug: "orthopedics",
              reasoning: "Joint pain and knee swelling are best evaluated by Orthopedics.",
              followUpQuestions: ["Did the pain start after exercise?"],
              emergencyContacts: {
                nationalAmbulance: "108",
                nationalEmergency: "112",
                hospitalEmergency: "+91 11 2345 6789",
              },
              disclaimer:
                "MediCare 360 AI Triage is an informational clinical decision-support tool.",
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true } });
    }),
  },
}));

describe("Phase 9: Frontend AI Triage & Admin Analytics Dashboard", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    localStorage.clear();
  });

  const renderWithProviders = (ui: React.ReactElement) =>
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>{ui}</BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    );

  describe("1. Patient AI Symptom Triage Page (/triage)", () => {
    it("renders triage input form with safety banner", () => {
      renderWithProviders(<TriagePage />);
      expect(screen.getByText(/Not Sure Which Doctor to Consult?/i)).toBeInTheDocument();
      expect(screen.getByText(/Emergency Clinical Notice/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/I've had continuous knee pain/i)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Evaluate Symptoms with AI Triage/i })
      ).toBeInTheDocument();
    });

    it("evaluates non-emergency symptoms and displays Orthopedics recommendation", async () => {
      renderWithProviders(<TriagePage />);

      const textarea = screen.getByPlaceholderText(/I've had continuous knee pain/i);
      fireEvent.change(textarea, {
        target: { value: "Knee joint stiffness and swelling after workout" },
      });

      const submitBtn = screen.getByRole("button", { name: /Evaluate Symptoms with AI Triage/i });
      await act(async () => {
        fireEvent.click(submitBtn);
      });

      expect(screen.getByText("Orthopedics")).toBeInTheDocument();
      expect(screen.getByText(/ROUTINE OUTPATIENT/i)).toBeInTheDocument();
      expect(screen.getByText(/Find Orthopedics Specialists/i)).toBeInTheDocument();
    });

    it("detects acute red flags and renders Emergency Takeover Alert", async () => {
      renderWithProviders(<TriagePage />);

      const textarea = screen.getByPlaceholderText(/I've had continuous knee pain/i);
      fireEvent.change(textarea, {
        target: { value: "Severe crushing chest pain radiating to left arm" },
      });

      const submitBtn = screen.getByRole("button", { name: /Evaluate Symptoms with AI Triage/i });
      await act(async () => {
        fireEvent.click(submitBtn);
      });

      expect(screen.getByText(/CRITICAL EMERGENCY DETECTED/i)).toBeInTheDocument();
      expect(screen.getByText(/Immediate Medical Attention Required/i)).toBeInTheDocument();
      expect(screen.getByText(/Call Ambulance \(108\)/i)).toBeInTheDocument();
      expect(screen.getByText(/MediCare ER Desk/i)).toBeInTheDocument();
    });
  });

  describe("2. Admin Analytics & KPI Dashboard Tab", () => {
    it("renders KPI cards and analytics charts", async () => {
      await act(async () => {
        renderWithProviders(<AnalyticsDashboardTab />);
      });

      // Verify KPI cards rendered
      expect(screen.getByText("TOTAL REVENUE")).toBeInTheDocument();
      expect(screen.getByText("₹2,45,000")).toBeInTheDocument();
      expect(screen.getByText("120")).toBeInTheDocument(); // total appointments
      expect(screen.getByText("79.2%")).toBeInTheDocument(); // completion rate
      expect(screen.getByText("12.5m")).toBeInTheDocument(); // avg wait time
      expect(screen.getByText("8.3%")).toBeInTheDocument(); // no-show rate

      // Verify sections
      expect(screen.getByText(/Revenue Trajectory \(INR\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Appointment Status Breakdown/i)).toBeInTheDocument();
      expect(screen.getByText(/OPD Peak-Hour Heatmap/i)).toBeInTheDocument();
      expect(screen.getByText(/Doctor Clinical Utilisation/i)).toBeInTheDocument();

      // Verify At-risk table item
      expect(screen.getByText("Aman Gupta")).toBeInTheDocument();
      expect(screen.getByText(/78 \/ 100 \(HIGH\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Call Patient/i)).toBeInTheDocument();
    });
  });
});

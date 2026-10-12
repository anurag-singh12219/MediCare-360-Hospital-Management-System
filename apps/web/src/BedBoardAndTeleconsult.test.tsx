import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { BrowserRouter, MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./context/AuthContext.js";
import { SocketProvider } from "./context/SocketContext.js";
import { LiveBedBoard } from "./components/ipd/LiveBedBoard.js";
import { TeleconsultPage } from "./pages/TeleconsultPage.js";

// Mock apiClient
vi.mock("./api/client.js", () => ({
  apiClient: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes("/beds/stats")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              totalBeds: 12,
              freeBeds: 8,
              occupiedBeds: 3,
              cleaningBeds: 1,
              occupancyRate: 25,
              wardBreakdown: [
                {
                  ward: "GENERAL_MALE",
                  total: 4,
                  free: 3,
                  occupied: 1,
                  cleaning: 0,
                  occupancyRate: 25,
                  dailyRate: 1500,
                },
                {
                  ward: "ICU",
                  total: 2,
                  free: 1,
                  occupied: 1,
                  cleaning: 0,
                  occupancyRate: 50,
                  dailyRate: 8500,
                },
              ],
            },
          },
        });
      }
      if (url.includes("/beds")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              beds: [
                {
                  _id: "bed-1",
                  bedNumber: "GM-101",
                  ward: "GENERAL_MALE",
                  status: "FREE",
                  dailyRate: 1500,
                },
                {
                  _id: "bed-2",
                  bedNumber: "GM-102",
                  ward: "GENERAL_MALE",
                  status: "OCCUPIED",
                  dailyRate: 1500,
                  patientName: "Rajesh Kumar",
                  patientPhone: "9876543210",
                  currentAdmissionId: {
                    _id: "adm-1",
                    admissionReason: "Acute Bronchitis",
                  },
                },
                {
                  _id: "bed-3",
                  bedNumber: "ICU-01",
                  ward: "ICU",
                  status: "CLEANING",
                  dailyRate: 8500,
                },
              ],
            },
          },
        });
      }
      if (url.includes("/doctors")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              doctors: [
                {
                  _id: "doc-1",
                  specialization: "Pulmonology",
                  userId: { fullName: "Dr. Ananya Roy" },
                },
              ],
            },
          },
        });
      }
      if (url.includes("/appointments/app-tele-1/teleconsult")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              appointmentId: "app-tele-1",
              doctorName: "Dr. Ananya Roy",
              patientName: "Rajesh Kumar",
              participantRole: "DOCTOR",
              isEligible: true,
              iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
              isCallActive: true,
              callWindowStart: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
              callWindowEnd: new Date(Date.now() + 25 * 60 * 1000).toISOString(),
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    }),
    post: vi.fn().mockImplementation((url: string) => {
      if (url.includes("/beds/admit")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              admission: { _id: "adm-new", uhid: "UHID-2026-9999" },
            },
          },
        });
      }
      if (url.includes("/consultations/notes")) {
        return Promise.resolve({
          data: {
            success: true,
            data: { success: true },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    }),
    patch: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
  },
}));

// Setup WebRTC mocks in jsdom
beforeEach(() => {
  // Mock getUserMedia
  Object.defineProperty(global.navigator, "mediaDevices", {
    value: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [
          { kind: "video", enabled: true, stop: vi.fn() },
          { kind: "audio", enabled: true, stop: vi.fn() },
        ],
        getVideoTracks: () => [{ enabled: true, stop: vi.fn() }],
        getAudioTracks: () => [{ enabled: true, stop: vi.fn() }],
      }),
    },
    writable: true,
    configurable: true,
  });

  // Mock RTCPeerConnection
  global.RTCPeerConnection = vi.fn().mockImplementation(() => ({
    createOffer: vi.fn().mockResolvedValue({ type: "offer", sdp: "v=0..." }),
    createAnswer: vi.fn().mockResolvedValue({ type: "answer", sdp: "v=0..." }),
    setLocalDescription: vi.fn().mockResolvedValue(undefined),
    setRemoteDescription: vi.fn().mockResolvedValue(undefined),
    addIceCandidate: vi.fn().mockResolvedValue(undefined),
    addTrack: vi.fn(),
    close: vi.fn(),
    onicecandidate: null,
    ontrack: null,
    onconnectionstatechange: null,
    iceConnectionState: "connected",
  })) as unknown as typeof RTCPeerConnection;
});

const renderWithProviders = (ui: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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

describe("Phase 10: IPD Live Bed Board & Teleconsultation", () => {
  describe("LiveBedBoard Component", () => {
    it("renders KPI statistics cards and bed board header", async () => {
      await act(async () => {
        renderWithProviders(<LiveBedBoard userRole="ADMIN" />);
      });

      expect(screen.getByText("TOTAL IPD BEDS")).toBeDefined();
      expect(screen.getByText("OCCUPIED BEDS")).toBeDefined();
      expect(screen.getByText("AVAILABLE (FREE)")).toBeDefined();
      expect(screen.getByText("UNDER CLEANING")).toBeDefined();
      expect(screen.getByText(/Refresh Bed Board/i)).toBeDefined();
    });

    it("displays ward groupings and individual bed cards", async () => {
      await act(async () => {
        renderWithProviders(<LiveBedBoard userRole="ADMIN" />);
      });

      // Bed Numbers
      expect(screen.getByText("GM-101")).toBeDefined();
      expect(screen.getByText("GM-102")).toBeDefined();
      expect(screen.getByText("ICU-01")).toBeDefined();

      // Patient Name & contact on Occupied Bed
      expect(screen.getByText(/Rajesh Kumar/i)).toBeDefined();
      expect(screen.getByText(/9876543210/i)).toBeDefined();
    });

    it("opens admission modal when clicking Admit on a free bed", async () => {
      await act(async () => {
        renderWithProviders(<LiveBedBoard userRole="ADMIN" />);
      });

      const admitButtons = screen.getAllByRole("button", { name: /Admit/i });
      expect(admitButtons.length).toBeGreaterThan(0);

      await act(async () => {
        fireEvent.click(admitButtons[0]);
      });

      // Modal appears
      expect(screen.getByText(/Inpatient Admission/i)).toBeDefined();
      expect(screen.getByPlaceholderText(/e\.g\. Rahul Sharma/i)).toBeDefined();
      expect(screen.getByPlaceholderText(/e\.g\. Acute abdominal pain/i)).toBeDefined();
    });
  });

  describe("TeleconsultPage Component", () => {
    it("initializes WebRTC room and renders media controls and clinical notes panel", async () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      await act(async () => {
        render(
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <SocketProvider>
                <MemoryRouter initialEntries={["/teleconsult/app-tele-1"]}>
                  <Routes>
                    <Route path="/teleconsult/:appointmentId" element={<TeleconsultPage />} />
                  </Routes>
                </MemoryRouter>
              </SocketProvider>
            </AuthProvider>
          </QueryClientProvider>
        );
      });

      // Peer participant banner
      expect(screen.getAllByText(/Rajesh Kumar/i).length).toBeGreaterThanOrEqual(1);

      // Clinical consultation workspace for attending doctor
      expect(screen.getByText("In-Call Clinical Consultation")).toBeDefined();
      expect(
        screen.getByPlaceholderText(/Chief complaints, symptoms observed via video/i)
      ).toBeDefined();

      // Video Controls (End Teleconsultation button)
      expect(screen.getByTitle("End Teleconsultation")).toBeDefined();
    });
  });
});

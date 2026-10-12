import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App.js";

describe("Phase 7: Web App Foundation & Patient Portal", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders MediCare 360 branding, hero headline and emergency hotline", async () => {
    render(<App />);

    // Brand and emergency strip
    expect(screen.getAllByText(/MediCare/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1800-360-9999/i).length).toBeGreaterThan(0);

    // Hero title & CTAs (asynchronously loaded via React.lazy Suspense)
    expect(
      await screen.findByRole("heading", { name: /Your Health, Our Sacred Priority/i })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: /Book Doctor Appointment/i })
    ).toBeInTheDocument();
  });

  it("renders clinical departments and doctor directory CTAs", async () => {
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: /Clinical Centers of Excellence/i })
    ).toBeInTheDocument();
    expect((await screen.findAllByText(/Cardiology/i)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/Neurology/i)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/Orthopedics/i)).length).toBeGreaterThan(0);
  });

  it("renders live queue features and NABH accreditation badges", async () => {
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: /How MediCare 360 Live Queue Works/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/NABH/i).length).toBeGreaterThan(0);
  });
});

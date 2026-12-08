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
      await screen.findByRole(
        "heading",
        { name: /Your Health, Our Sacred Priority/i },
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: /Book Doctor Appointment/i }, { timeout: 5000 })
    ).toBeInTheDocument();
  });

  it("renders clinical departments and doctor directory CTAs", async () => {
    render(<App />);

    expect(
      await screen.findByRole(
        "heading",
        { name: /Clinical Centers of Excellence/i },
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText(/Cardiology/i, {}, { timeout: 5000 })).length
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText(/Neurology/i, {}, { timeout: 5000 })).length
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText(/Orthopedics/i, {}, { timeout: 5000 })).length
    ).toBeGreaterThan(0);
  });

  it("renders live queue features and NABH accreditation badges", async () => {
    render(<App />);

    expect(
      await screen.findByRole(
        "heading",
        { name: /How MediCare 360 Live Queue Works/i },
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(screen.getAllByText(/NABH/i).length).toBeGreaterThan(0);
  });
});

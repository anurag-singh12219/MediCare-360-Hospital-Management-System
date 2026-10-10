import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App.js";

describe("Web App Smoke Test", () => {
  it("renders MediCare 360 header and verified roles", () => {
    render(<App />);
    expect(screen.getByText("MediCare 360")).toBeInTheDocument();
    expect(screen.getByText("PATIENT")).toBeInTheDocument();
    expect(screen.getByText("DOCTOR")).toBeInTheDocument();
    expect(screen.getByText("ADMIN")).toBeInTheDocument();
    expect(screen.getByText("RECEPTIONIST")).toBeInTheDocument();
  });
});

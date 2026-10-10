import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

describe("API Health & App Factory", () => {
  const app = createApp();

  it("GET /health returns 200 with healthy status and metadata", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("healthy");
    expect(res.body.data.services.database).toBe("connected");
    expect(res.headers["x-request-id"]).toBeDefined();
  });

  it("GET /ready returns 200 ready", async () => {
    const res = await request(app).get("/ready");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ready");
  });

  it("propagates provided X-Request-Id header", async () => {
    const customId = "custom-test-request-id-12345";
    const res = await request(app).get("/health").set("X-Request-Id", customId);

    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBe(customId);
  });

  it("returns standard 404 JSON for nonexistent routes", async () => {
    const res = await request(app).get("/non-existent-route");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.error.message).toContain("Cannot GET /non-existent-route");
  });
});

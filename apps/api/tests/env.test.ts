import { describe, it, expect } from "vitest";
import { validateEnv } from "../src/config/env.js";

describe("Environment Validation", () => {
  it("validates successfully with default/valid environment", () => {
    const valid = validateEnv({
      NODE_ENV: "test",
      PORT: "5000",
      MONGODB_URI: "mongodb://localhost:27017/test",
      REDIS_URL: "redis://localhost:6379",
    });

    expect(valid.PORT).toBe(5000);
    expect(valid.NODE_ENV).toBe("test");
  });

  it("throws clear error when required values are invalid", () => {
    expect(() => {
      validateEnv(
        {
          PORT: "-10", // Invalid port
        },
        false // Do not exit, throw error
      );
    }).toThrow("Environment validation failed");
  });
});

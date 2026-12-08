import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .default("mongodb://localhost:27017/medicare360?directConnection=true"),
  REDIS_URL: z.string().min(1, "REDIS_URL is required").default("redis://localhost:6379"),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, "JWT_ACCESS_SECRET must be at least 16 chars")
    .default("dev_access_secret_key_medicare360_replace_in_prod"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, "JWT_REFRESH_SECRET must be at least 16 chars")
    .default("dev_refresh_secret_key_medicare360_replace_in_prod"),
  RAZORPAY_KEY_ID: z.string().default("rzp_test_placeholder_key_id"),
  RAZORPAY_KEY_SECRET: z.string().default("rzp_test_placeholder_key_secret"),
  RAZORPAY_WEBHOOK_SECRET: z.string().default("rzp_test_webhook_secret"),
  MOCK_PAYMENTS: z
    .enum(["true", "false"])
    .default("true")
    .transform((val) => val === "true"),
  GEMINI_API_KEY: z.string().default(""),
});

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
  exitOnError = process.env.NODE_ENV !== "test" && rawEnv.NODE_ENV !== "test"
): Env {
  const result = EnvSchema.safeParse(rawEnv);

  if (!result.success) {
    const errorDetails = result.error.errors
      .map((err) => `  - ${err.path.join(".")}: ${err.message}`)
      .join("\n");
    console.error(
      `\x1b[31m[CONFIG ERROR] Invalid environment configuration:\n${errorDetails}\x1b[0m`
    );
    if (exitOnError) {
      process.exit(1);
    }
    throw new Error(`Environment validation failed:\n${errorDetails}`);
  }

  return result.data;
}

export const env = validateEnv();

/**
 * Parses a comma-separated CORS_ORIGIN string into a single origin or array of origins.
 */
export function parseCorsOrigins(originStr: string): string | string[] {
  const origins = originStr
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return origins.length <= 1 ? (origins[0] ?? "http://localhost:5173") : origins;
}

process.env.LOAD_TEST = "true";

import http, { Server } from "node:http";
import autocannon, { Result } from "autocannon";
import mongoose from "mongoose";
import { createApp } from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/db.js";
import { Doctor } from "../../src/modules/doctors/doctor.model.js";
import { logger } from "../../src/config/logger.js";

async function runBenchmark(title: string, opts: autocannon.Options): Promise<Result> {
  console.info(`\n------------------------------------------------------------`);
  console.info(`Running Benchmark: ${title}`);
  console.info(
    `Target: ${opts.url} | Concurrency: ${opts.connections} | Duration: ${opts.duration}s`
  );
  console.info(`------------------------------------------------------------`);

  return new Promise((resolve, reject) => {
    autocannon(opts, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
  });
}

function formatResult(result: Result): void {
  console.info(`\nBenchmark Results:`);
  console.info(
    `  Requests:     ${result.requests.total} total (${result.requests.average.toFixed(1)} req/sec)`
  );
  console.info(`  Throughput:   ${(result.throughput.average / 1024 / 1024).toFixed(2)} MB/sec`);
  console.info(`  Latency:`);
  console.info(`    Average:    ${result.latency.average.toFixed(2)} ms`);
  console.info(`    p50:        ${result.latency.p50} ms`);
  console.info(`    p90:        ${result.latency.p90} ms`);
  console.info(`    p99:        ${result.latency.p99} ms`);
  console.info(`  Errors:       ${result.errors}`);
  console.info(`  Timeouts:     ${result.timeouts}`);
  console.info(`  2xx:          ${result["2xx"]}`);
  console.info(`  Non-2xx:      ${result.non2xx}`);
}

async function main(): Promise<void> {
  let server: Server | null = null;
  let baseUrl = process.env.API_URL || "";

  await connectDatabase();

  if (!baseUrl) {
    const testPort = 4005;
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(testPort, () => {
        logger.info(`Load test server listening on port ${testPort}`);
        baseUrl = `http://localhost:${testPort}`;
        resolve();
      });
    });
  }

  try {
    // 1. Find a seeded doctor ID
    const doctor = await Doctor.findOne({ isActive: true });
    const doctorId = doctor ? doctor._id.toString() : new mongoose.Types.ObjectId().toString();
    const today = new Date().toISOString().split("T")[0];

    console.info(`\n============================================================`);
    console.info(`   MEDICARE 360 - AUTOCANNON HIGH-CONCURRENCY LOAD TEST    `);
    console.info(`============================================================`);

    // Scenario 1: Prometheus Metrics & Health Liveness Endpoint
    const healthResult = await runBenchmark("Health Liveness Endpoint", {
      url: `${baseUrl}/health`,
      connections: 50,
      duration: 5,
      pipelining: 1,
    });
    formatResult(healthResult);

    // Scenario 2: Public Doctor Catalog Search
    const catalogResult = await runBenchmark("Doctor Directory Search Endpoint", {
      url: `${baseUrl}/api/v1/doctors`,
      connections: 50,
      duration: 5,
      pipelining: 1,
    });
    formatResult(catalogResult);

    // Scenario 3: Slot Generation & Availability Query
    const slotResult = await runBenchmark("Doctor Slot Availability Engine", {
      url: `${baseUrl}/api/v1/doctors/${doctorId}/slots?date=${today}`,
      connections: 50,
      duration: 5,
      pipelining: 1,
    });
    formatResult(slotResult);

    console.info(`\n============================================================`);
    console.info(`LOAD TEST SUMMARY FOR INTERVIEW SHOWCASE & ARCHITECTURE SPEC`);
    console.info(
      ` - Health Liveness Throughput:   ${healthResult.requests.average.toFixed(0)} req/sec (p99: ${healthResult.latency.p99} ms)`
    );
    console.info(
      ` - Doctor Directory Throughput:  ${catalogResult.requests.average.toFixed(0)} req/sec (p99: ${catalogResult.latency.p99} ms)`
    );
    console.info(
      ` - Slot Generator Throughput:    ${slotResult.requests.average.toFixed(0)} req/sec (p99: ${slotResult.latency.p99} ms)`
    );
    const totalErrs = healthResult.errors + catalogResult.errors + slotResult.errors;
    const totalTimeouts = healthResult.timeouts + catalogResult.timeouts + slotResult.timeouts;
    const totalNon2xx = healthResult.non2xx + catalogResult.non2xx + slotResult.non2xx;
    const totalErrors = totalErrs + totalTimeouts + totalNon2xx;
    console.info(
      ` - ${totalErrors === 0 ? "Zero" : totalErrors} Socket/HTTP Errors across concurrent client connections (errors: ${totalErrs}, timeouts: ${totalTimeouts}, non2xx: ${totalNon2xx})`
    );
    console.info(`============================================================\n`);
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});

import mongoose from "mongoose";
import dotenv from "dotenv";
import { Appointment } from "../modules/appointments/appointment.model.js";
import { Invoice } from "../modules/invoices/invoice.model.js";
import { QueueTicket } from "../modules/queue/queueTicket.model.js";
import { Doctor } from "../modules/doctors/doctor.model.js";
import { Patient } from "../modules/patients/patient.model.js";
import { User } from "../modules/users/user.model.js";
import { AppointmentStatus, AppointmentType, UserRole } from "@medicare360/shared";

dotenv.config();

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/medicare360?replicaSet=rs0";

async function runLargeSeed() {
  const targetCount = parseInt(
    process.argv.find((arg) => arg.startsWith("--count="))?.split("=")[1] || "50000",
    10
  );

  console.info(`\n========================================================`);
  console.info(` MediCare 360: High-Volume Analytics Benchmark Seeder`);
  console.info(` Target volume: ${targetCount.toLocaleString()} appointments`);
  console.info(` Target URI: ${MONGODB_URI}`);
  console.info(`========================================================\n`);

  await mongoose.connect(MONGODB_URI);
  console.info("Connected to MongoDB.");

  // Fetch or find doctors
  let doctors = await Doctor.find().lean();
  let patients = await Patient.find().lean();
  let adminUser = await User.findOne({ role: UserRole.ADMIN }).lean();

  if (doctors.length === 0 || patients.length === 0 || !adminUser) {
    console.info("Base catalogue not detected. Creating fallback doctors & patients...");

    if (!adminUser) {
      adminUser = await User.create({
        fullName: "System Admin",
        email: `admin.benchmark.${Date.now()}@medicare360.local`,
        passwordHash: "hash",
        role: UserRole.ADMIN,
        isVerified: true,
      });
    }

    // Create 4 benchmark doctors
    const newDoctors = [];
    for (let i = 1; i <= 4; i++) {
      const docUser = await User.create({
        fullName: `Dr. Benchmark Doctor ${i}`,
        email: `doc.bench.${i}.${Date.now()}@medicare360.local`,
        passwordHash: "hash",
        role: UserRole.DOCTOR,
        isVerified: true,
      });
      const doc = await Doctor.create({
        userId: docUser._id,
        specialization: i % 2 === 0 ? "Cardiology" : "General Medicine",
        experienceYears: 10 + i,
        consultationFee: 800,
        slotDurationMin: 30,
        isActive: true,
      });
      newDoctors.push(doc);
    }
    doctors = newDoctors;

    // Create 10 benchmark patients
    const newPatients = [];
    for (let i = 1; i <= 10; i++) {
      const patUser = await User.create({
        fullName: `Benchmark Patient ${i}`,
        email: `pat.bench.${i}.${Date.now()}@medicare360.local`,
        passwordHash: "hash",
        role: UserRole.PATIENT,
        isVerified: true,
      });
      const pat = await Patient.create({
        userId: patUser._id,
        dob: new Date("1990-01-01"),
        gender: "MALE",
        bloodGroup: "O+",
      });
      newPatients.push(pat);
    }
    patients = newPatients;
  }

  console.info(
    `Seeding using ${doctors.length} doctors, ${patients.length} patients, created by ${adminUser.fullName}...`
  );

  const startTime = Date.now();
  const batchSize = 5000;
  const totalBatches = Math.ceil(targetCount / batchSize);

  const statuses = [
    AppointmentStatus.COMPLETED,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.BOOKED,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.NO_SHOW,
  ];

  const nowMs = Date.now();
  const oneYearMs = 365 * 24 * 3600 * 1000;
  const tokenCounters = new Map<string, number>();

  for (let b = 0; b < totalBatches; b++) {
    const currentBatchSize = Math.min(batchSize, targetCount - b * batchSize);
    const appointmentDocs: Array<Record<string, unknown>> = [];
    const invoiceDocs: Array<Record<string, unknown>> = [];
    const queueTicketDocs: Array<Record<string, unknown>> = [];

    for (let i = 0; i < currentBatchSize; i++) {
      const doc = doctors[i % doctors.length]!;
      const pat = patients[i % patients.length]!;
      const status = statuses[i % statuses.length];

      // Random timestamp in past 365 days
      const offsetMs = Math.floor(Math.random() * oneYearMs);
      const startAt = new Date(nowMs - offsetMs);
      const createdAt = new Date(
        startAt.getTime() - (Math.floor(Math.random() * 7) + 1) * 86400000
      );
      const apptId = new mongoose.Types.ObjectId();

      appointmentDocs.push({
        _id: apptId,
        doctorId: doc._id,
        patientId: pat._id,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60000),
        type: AppointmentType.CONSULT,
        status,
        fee: doc.consultationFee || 800,
        paymentStatus: status === AppointmentStatus.COMPLETED ? "PAID" : "PENDING",
        createdBy: adminUser._id,
        createdAt,
        updatedAt: startAt,
      });

      if (status === AppointmentStatus.COMPLETED) {
        invoiceDocs.push({
          invoiceNumber: `INV-BENCH-${b * batchSize + i + 100000}`,
          appointmentId: apptId,
          patientId: pat._id,
          doctorId: doc._id,
          status: "PAID",
          lineItems: [
            {
              description: "Consultation Fee",
              quantity: 1,
              unitPrice: 800,
              amount: 800,
            },
          ],
          subtotal: 800,
          taxRate: 0.18,
          taxAmount: 144,
          discount: 0,
          total: 944,
          paidAt: startAt,
          createdAt: startAt,
          updatedAt: startAt,
        });

        const dateStr = startAt.toISOString().slice(0, 10);
        const dateKey = `${doc._id.toString()}_${dateStr}`;
        const tokenNumber = (tokenCounters.get(dateKey) || 0) + 1;
        tokenCounters.set(dateKey, tokenNumber);

        queueTicketDocs.push({
          appointmentId: apptId,
          doctorId: doc._id,
          patientId: pat._id,
          date: dateStr,
          tokenNumber,
          status: "DONE",
          calledAt: new Date(startAt.getTime() + 15 * 60000),
          startedAt: new Date(startAt.getTime() + 16 * 60000),
          finishedAt: new Date(startAt.getTime() + 32 * 60000),
          durationMinutes: 16,
          createdAt: startAt,
          updatedAt: startAt,
        });
      }
    }

    await Appointment.insertMany(appointmentDocs, { ordered: false });
    if (invoiceDocs.length > 0) {
      await Invoice.insertMany(invoiceDocs, { ordered: false });
    }
    if (queueTicketDocs.length > 0) {
      await QueueTicket.insertMany(queueTicketDocs, { ordered: false });
    }

    const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
    console.info(
      `Inserted batch ${b + 1}/${totalBatches} (${(
        (b + 1) *
        currentBatchSize
      ).toLocaleString()} appointments) in ${elapsedSec}s`
    );
  }

  const totalElapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.info(
    `\nSuccessfully seeded ${targetCount.toLocaleString()} appointments in ${totalElapsed}s!`
  );

  // Run Explain query to verify index usage and performance
  console.info("\nRunning explain() on Overview Analytics aggregation pipeline...");
  const explainResult = (await Appointment.aggregate([
    {
      $match: {
        startAt: { $gte: new Date(nowMs - 30 * 86400000), $lte: new Date(nowMs) },
      },
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]).explain("executionStats")) as {
    executionStats?: {
      executionTimeMillis?: number;
      totalDocsExamined?: number;
      nReturned?: number;
    };
  };

  const stats = explainResult.executionStats;
  console.info(`Execution Stats for 30-day aggregation over high-volume data:`);
  console.info(` - Execution Time: ${stats?.executionTimeMillis} ms`);
  console.info(` - Total Docs Examined: ${stats?.totalDocsExamined}`);
  console.info(` - Output Docs: ${stats?.nReturned}`);

  await mongoose.disconnect();
  console.info("\nDisconnected. High-volume seed completed successfully.\n");
}

runLargeSeed().catch((err) => {
  console.error("High-volume seed error:", err);
  process.exit(1);
});

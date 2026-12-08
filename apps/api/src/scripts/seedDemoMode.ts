import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Patient } from "../modules/patients/patient.model.js";
import { Department } from "../modules/departments/department.model.js";
import { Doctor } from "../modules/doctors/doctor.model.js";
import { AvailabilityRule } from "../modules/availability/availabilityRule.model.js";
import { Package } from "../modules/packages/package.model.js";
import { Medicine } from "../modules/clinical/medicine.model.js";
import { Bed } from "../modules/beds/bed.model.js";
import { Appointment } from "../modules/appointments/appointment.model.js";
import { QueueTicket } from "../modules/queue/queueTicket.model.js";
import { Encounter } from "../modules/clinical/encounter.model.js";
import { Prescription } from "../modules/clinical/prescription.model.js";
import {
  UserRole,
  BedStatus,
  AppointmentStatus,
  AppointmentType,
  AppointmentSource,
} from "@medicare360/shared";
import { logger } from "../config/logger.js";

export async function seedDemoMode(): Promise<void> {
  await connectDatabase();
  logger.info("Initializing MediCare 360 Seeded Demo Mode...");

  try {
    const salt = await bcrypt.genSalt(10);
    const hash = (pwd: string) => bcrypt.hashSync(pwd, salt);

    // 1. Seed Core Departments
    const departments = [
      {
        name: "Cardiology",
        slug: "cardiology",
        icon: "HeartPulse",
        description: "Comprehensive heart care, advanced diagnostics, ECG, and cardiac therapies.",
      },
      {
        name: "Neurology",
        slug: "neurology",
        icon: "Brain",
        description:
          "Specialized care for neurological disorders, stroke prevention, and brain health.",
      },
      {
        name: "Orthopedics",
        slug: "orthopedics",
        icon: "Bone",
        description:
          "Joint replacements, sports injuries, fracture management, and spine treatment.",
      },
      {
        name: "Pediatrics",
        slug: "pediatrics",
        icon: "Baby",
        description:
          "Infant, child, and adolescent healthcare, developmental tracking, and vaccination.",
      },
      {
        name: "General Medicine",
        slug: "general-medicine",
        icon: "Stethoscope",
        description:
          "Primary adult healthcare, acute disease treatment, and chronic illness management.",
      },
    ];

    const deptMap: Record<string, mongoose.Types.ObjectId> = {};
    for (const d of departments) {
      const deptDoc = await Department.findOneAndUpdate(
        { slug: d.slug },
        { ...d, isActive: true },
        { upsert: true, new: true }
      );
      deptMap[d.slug] = deptDoc._id;
    }
    logger.info("Departments seeded successfully");

    // 2. Demo User 1: ADMIN
    await User.findOneAndUpdate(
      { email: "admin@medicare360.com" },
      {
        email: "admin@medicare360.com",
        fullName: "Dr. Rajeshwar Sharma (Medical Director)",
        passwordHash: hash("Admin@123"),
        role: UserRole.ADMIN,
        isVerified: true,
        status: "ACTIVE",
      },
      { upsert: true, new: true }
    );

    // 3. Demo User 2: DOCTOR
    const doctorUser = await User.findOneAndUpdate(
      { email: "doctor.vikram@medicare360.com" },
      {
        email: "doctor.vikram@medicare360.com",
        fullName: "Dr. Vikram Mehta",
        passwordHash: hash("Doctor@123"),
        role: UserRole.DOCTOR,
        isVerified: true,
        status: "ACTIVE",
      },
      { upsert: true, new: true }
    );

    const doctorProfile = await Doctor.findOneAndUpdate(
      { userId: doctorUser._id },
      {
        userId: doctorUser._id,
        departmentId: deptMap["cardiology"],
        specialization: "Senior Interventional Cardiologist",
        qualification: "MBBS, MD (Medicine), DM (Cardiology), FACC",
        experienceYears: 18,
        consultationFee: 1200,
        bio: "Specializing in coronary angioplasty, radial interventions, structural heart diseases, and preventive cardiology.",
        avatarUrl: "/seed-images/D1.png",
        isActive: true,
      },
      { upsert: true, new: true }
    );

    // Ensure Availability Rule for Dr. Vikram Mehta
    await AvailabilityRule.findOneAndUpdate(
      { doctorId: doctorProfile._id },
      {
        doctorId: doctorProfile._id,
        daysOfWeek: [1, 2, 3, 4, 5, 6], // Mon-Sat
        startTime: "09:00",
        endTime: "17:00",
        slotDurationMinutes: 30,
        maxBookingsPerSlot: 1,
        breakStartTime: "13:00",
        breakEndTime: "14:00",
        isActive: true,
      },
      { upsert: true, new: true }
    );
    logger.info("Doctor profile and availability rules seeded");

    // 4. Demo User 3: RECEPTIONIST
    await User.findOneAndUpdate(
      { email: "receptionist.priya@medicare360.com" },
      {
        email: "receptionist.priya@medicare360.com",
        fullName: "Priya Sharma",
        passwordHash: hash("Reception@123"),
        role: UserRole.RECEPTIONIST,
        isVerified: true,
        status: "ACTIVE",
      },
      { upsert: true, new: true }
    );
    logger.info("Receptionist user seeded");

    // 5. Demo User 4: PATIENT
    const patientUser = await User.findOneAndUpdate(
      { email: "patient.anand@medicare360.com" },
      {
        email: "patient.anand@medicare360.com",
        fullName: "Anand Verma",
        passwordHash: hash("Patient@123"),
        role: UserRole.PATIENT,
        isVerified: true,
        status: "ACTIVE",
      },
      { upsert: true, new: true }
    );

    const patientProfile = await Patient.findOneAndUpdate(
      { userId: patientUser._id },
      {
        userId: patientUser._id,
        dob: new Date("1985-06-15"),
        gender: "MALE",
        bloodGroup: "O+",
        allergies: ["Penicillin", "Sulfa drugs"],
        chronicConditions: ["Hypertension", "Type 2 Diabetes"],
        emergencyContact: "+91 98765 43211 (Sunita Verma - Spouse)",
        abhaId: "91-4285-8492-1049",
      },
      { upsert: true, returnDocument: "after" }
    );
    logger.info("Patient profile seeded");

    // 6. Packages & Medicines
    await Package.findOneAndUpdate(
      { slug: "executive-cardiac-checkup" },
      {
        name: "Executive Cardiac Wellness Package",
        slug: "executive-cardiac-checkup",
        description:
          "Comprehensive 28-parameter cardiac screening with 2D Echo, TMT, Lipid Profile, and Cardiologist consultation.",
        departmentId: deptMap["cardiology"],
        price: 4999,
        discountedPrice: 3499,
        testsIncluded: [
          "Complete Blood Count (CBC)",
          "Lipid Profile Extended",
          "HbA1c & Fasting Blood Sugar",
          "Electrocardiogram (ECG)",
          "2D Echocardiogram with Doppler",
          "Treadmill Stress Test (TMT)",
          "Cardiology Senior Consultation",
        ],
        durationHours: 3,
        isActive: true,
      },
      { upsert: true, new: true }
    );

    const sampleMedicines = [
      {
        name: "Metformin Hydrochloride",
        brandName: "Glycomet 500",
        form: "TABLET",
        strength: "500mg",
        defaultDosage: "1 tablet twice daily after meals",
        sideEffects: ["Mild nausea", "Metalic taste"],
      },
      {
        name: "Telmisartan",
        brandName: "Telma 40",
        form: "TABLET",
        strength: "40mg",
        defaultDosage: "1 tablet once daily in the morning",
        sideEffects: ["Mild dizziness"],
      },
      {
        name: "Atorvastatin Calcium",
        brandName: "Atorva 10",
        form: "TABLET",
        strength: "10mg",
        defaultDosage: "1 tablet at bedtime",
        sideEffects: ["Muscle aches"],
      },
    ];

    for (const med of sampleMedicines) {
      await Medicine.findOneAndUpdate(
        { name: med.name },
        { ...med, isActive: true },
        { upsert: true }
      );
    }
    logger.info("Packages and Medicines seeded");

    // 7. Seed Sample Bed Inventory (ICU, HDU, General, Private)
    const beds = [
      {
        bedNumber: "ICU-101",
        ward: "ICU",
        dailyRate: 7500,
        status: BedStatus.OCCUPIED,
        patientName: "Ramesh Gupta",
        notes: "Post-CABG recovery",
      },
      { bedNumber: "ICU-102", ward: "ICU", dailyRate: 7500, status: BedStatus.FREE },
      {
        bedNumber: "ICU-103",
        ward: "ICU",
        dailyRate: 7500,
        status: BedStatus.CLEANING,
        notes: "Ventilator calibration",
      },
      { bedNumber: "HDU-201", ward: "HDU", dailyRate: 4500, status: BedStatus.FREE },
      {
        bedNumber: "HDU-202",
        ward: "HDU",
        dailyRate: 4500,
        status: BedStatus.OCCUPIED,
        patientName: "Anita Sharma",
      },
      { bedNumber: "GW-301", ward: "General Ward", dailyRate: 1500, status: BedStatus.FREE },
      {
        bedNumber: "GW-302",
        ward: "General Ward",
        dailyRate: 1500,
        status: BedStatus.OCCUPIED,
        patientName: "Kishore Kumar",
      },
      { bedNumber: "GW-303", ward: "General Ward", dailyRate: 1500, status: BedStatus.FREE },
      { bedNumber: "PR-401", ward: "Private Room", dailyRate: 3500, status: BedStatus.FREE },
      {
        bedNumber: "PR-402",
        ward: "Private Room",
        dailyRate: 3500,
        status: BedStatus.OCCUPIED,
        patientName: "Anand Verma",
        patientId: patientProfile._id,
      },
    ];

    for (const b of beds) {
      await Bed.findOneAndUpdate({ bedNumber: b.bedNumber }, { ...b }, { upsert: true });
    }
    logger.info("Bed inventory seeded");

    // 8. Seed Appointments & Queue Tickets
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const appointmentTime = new Date(today);
    appointmentTime.setHours(10, 0, 0, 0);
    const appointmentEndTime = new Date(today);
    appointmentEndTime.setHours(10, 30, 0, 0);

    const activeAppt = await Appointment.findOneAndUpdate(
      {
        patientId: patientProfile._id,
        doctorId: doctorProfile._id,
        startAt: appointmentTime,
      },
      {
        patientId: patientProfile._id,
        doctorId: doctorProfile._id,
        type: AppointmentType.CONSULT,
        startAt: appointmentTime,
        endAt: appointmentEndTime,
        status: AppointmentStatus.BOOKED,
        source: AppointmentSource.ONLINE,
        fee: 1200,
        paymentStatus: "PAID",
        createdBy: patientUser._id,
      },
      { upsert: true, new: true }
    );

    // Queue ticket for today
    await QueueTicket.findOneAndUpdate(
      {
        doctorId: doctorProfile._id,
        date: todayStr,
        tokenNumber: 12,
      },
      {
        appointmentId: activeAppt._id,
        doctorId: doctorProfile._id,
        patientId: patientProfile._id,
        date: todayStr,
        tokenNumber: 12,
        status: "CALLED",
        calledAt: new Date(),
      },
      { upsert: true }
    );

    // 9. Past Completed Encounter & Prescription for Patient History
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 14);
    pastDate.setHours(10, 0, 0, 0);

    const pastAppt = await Appointment.findOneAndUpdate(
      {
        patientId: patientProfile._id,
        doctorId: doctorProfile._id,
        startAt: pastDate,
      },
      {
        patientId: patientProfile._id,
        doctorId: doctorProfile._id,
        type: AppointmentType.CONSULT,
        startAt: pastDate,
        endAt: new Date(pastDate.getTime() + 30 * 60000),
        status: AppointmentStatus.COMPLETED,
        source: AppointmentSource.ONLINE,
        fee: 1200,
        paymentStatus: "PAID",
        createdBy: patientUser._id,
      },
      { upsert: true, new: true }
    );

    const encounter = await Encounter.findOneAndUpdate(
      { appointmentId: pastAppt._id },
      {
        patientId: patientProfile._id,
        doctorId: doctorProfile._id,
        appointmentId: pastAppt._id,
        complaints: "Routine hypertension and glucose checkup. Occasional mild fatigue.",
        vitals: {
          bp: "128/82",
          pulse: 74,
          temp: 98.4,
          spo2: 99,
          weight: 76.5,
        },
        diagnosis: ["Essential Hypertension", "Type 2 Diabetes Mellitus"],
        notes:
          "Patient compliant with medications and lifestyle modifications. Recommended walking 30 mins daily and low-sodium diet.",
        status: "COMPLETED",
      },
      { upsert: true, returnDocument: "after" }
    );

    await Prescription.findOneAndUpdate(
      { verificationHash: "hash_demo_prescription_anand_verma_2026" },
      {
        encounterId: encounter._id,
        patientId: patientProfile._id,
        doctorId: doctorProfile._id,
        appointmentId: pastAppt._id,
        items: [
          {
            name: "Telmisartan (Telma 40)",
            dose: "40mg",
            frequency: "1-0-0 (Once daily morning)",
            durationDays: 30,
            instructions: "Take after breakfast with water",
          },
          {
            name: "Metformin (Glycomet 500)",
            dose: "500mg",
            frequency: "1-0-1 (Twice daily)",
            durationDays: 30,
            instructions: "Take immediately after breakfast and dinner",
          },
        ],
        warnings: [],
        overrideAcknowledged: true,
        verificationHash: "hash_demo_prescription_anand_verma_2026",
      },
      { upsert: true }
    );
    logger.info("Encounter and Prescription history seeded");

    // Output clean summary
    console.info(
      "\n================================================================================"
    );
    console.info(
      "            MEDICARE 360 - SEEDED DEMO MODE PROVISIONED SUCCESSFULLY            "
    );
    console.info(
      "================================================================================"
    );
    console.info("\nOne-Click Test Credentials for Demonstrations & Role-Based Testing:\n");
    console.info(
      "┌──────────────┬──────────────────────────────────┬──────────────┬───────────────────────────────┐"
    );
    console.info(
      "│ Role         │ Email                            │ Password     │ Persona & Access              │"
    );
    console.info(
      "├──────────────┼──────────────────────────────────┼──────────────┼───────────────────────────────┤"
    );
    console.info(
      "│ ADMIN        │ admin@medicare360.com            │ Admin@123    │ Full Admin Dashboard & Ops    │"
    );
    console.info(
      "│ DOCTOR       │ doctor.vikram@medicare360.com    │ Doctor@123   │ Doctor Workspace & EMR        │"
    );
    console.info(
      "│ RECEPTIONIST │ receptionist.priya@medicare360.com│ Reception@123│ Front Desk, Beds & Billing   │"
    );
    console.info(
      "│ PATIENT      │ patient.anand@medicare360.com    │ Patient@123  │ Patient Portal & Teleconsult  │"
    );
    console.info(
      "└──────────────┴──────────────────────────────────┴──────────────┴───────────────────────────────┘"
    );
    console.info("\nLive Sample Data Loaded:");
    console.info(" - 5 Core Clinical Departments (Cardiology, Neurology, Ortho, etc.)");
    console.info(" - Dr. Vikram Mehta profile with Active Availability Rule (Mon-Sat 09:00-17:00)");
    console.info(
      " - Anand Verma Patient Profile (UHID: MC-2026-00428, O+, Allergies, Chronic Conditions)"
    );
    console.info(
      " - Active & Past Appointments, Live Queue Token #12, Prescription & Encounter History"
    );
    console.info(" - 10 Inpatient Beds across ICU, HDU, General Ward, and Private Suites");
    console.info(
      "================================================================================\n"
    );
  } finally {
    await disconnectDatabase();
  }
}

seedDemoMode()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error({ err }, "Demo mode seeding failed");
    process.exit(1);
  });

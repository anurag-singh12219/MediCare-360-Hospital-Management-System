import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Patient } from "../modules/patients/patient.model.js";
import { Department } from "../modules/departments/department.model.js";
import { Doctor } from "../modules/doctors/doctor.model.js";
import { AvailabilityRule } from "../modules/availability/availabilityRule.model.js";
import { Package } from "../modules/packages/package.model.js";
import { Medicine, Interaction } from "../modules/clinical/medicine.model.js";
import { UserRole } from "@medicare360/shared";
import { logger } from "../config/logger.js";

async function seedCatalogue(): Promise<void> {
  await connectDatabase();

  try {
    logger.info("Starting MediCare 360 full catalogue seeding...");

    const salt = await bcrypt.genSalt(10);
    const defaultPasswordHash = await bcrypt.hash("Password@123456", salt);

    // 1. Seed 8 Departments
    const departmentData = [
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
        name: "Dermatology",
        slug: "dermatology",
        icon: "Sparkles",
        description:
          "Advanced clinical and cosmetic skincare, allergy testing, and hair restoration.",
      },
      {
        name: "General Medicine",
        slug: "general-medicine",
        icon: "Stethoscope",
        description: "Primary care, chronic disease management, fevers, and health wellness.",
      },
      {
        name: "Gynecology & Obstetrics",
        slug: "gynecology",
        icon: "Users",
        description:
          "Maternity care, reproductive health, ultrasound, and women's preventive wellness.",
      },
      {
        name: "Ophthalmology",
        slug: "ophthalmology",
        icon: "Eye",
        description:
          "Vision screening, cataract procedures, diabetic retinopathy, and laser eye care.",
      },
    ];

    const departmentMap = new Map<string, string>();
    for (const d of departmentData) {
      const dept = await Department.findOneAndUpdate({ slug: d.slug }, d, {
        upsert: true,
        new: true,
      });
      departmentMap.set(d.slug, dept._id.toString());
    }
    logger.info(`Seeded ${departmentData.length} departments.`);

    // 2. Seed 3 Demo Users per Role
    const demoUsers = [
      { email: "admin@medicare360.local", fullName: "Chief Admin Officer", role: UserRole.ADMIN },
      {
        email: "reception1@medicare360.local",
        fullName: "Pooja Verma",
        role: UserRole.RECEPTIONIST,
      },
      {
        email: "reception2@medicare360.local",
        fullName: "Karan Johar",
        role: UserRole.RECEPTIONIST,
      },
      {
        email: "reception3@medicare360.local",
        fullName: "Sunita Roy",
        role: UserRole.RECEPTIONIST,
      },
      {
        email: "patient1@medicare360.local",
        fullName: "Aarav Sharma",
        role: UserRole.PATIENT,
        phone: "+919876500001",
        gender: "MALE",
        bloodGroup: "O+",
      },
      {
        email: "patient2@medicare360.local",
        fullName: "Meera Nair",
        role: UserRole.PATIENT,
        phone: "+919876500002",
        gender: "FEMALE",
        bloodGroup: "B+",
      },
      {
        email: "patient3@medicare360.local",
        fullName: "Kabir Mehta",
        role: UserRole.PATIENT,
        phone: "+919876500003",
        gender: "MALE",
        bloodGroup: "A+",
      },
    ];

    for (const u of demoUsers) {
      const user = await User.findOneAndUpdate(
        { email: u.email },
        {
          email: u.email,
          fullName: u.fullName,
          passwordHash: defaultPasswordHash,
          role: u.role,
          phone: u.phone || null,
          isVerified: true,
          status: "ACTIVE",
        },
        { upsert: true, new: true }
      );

      if (u.role === UserRole.PATIENT) {
        await Patient.findOneAndUpdate(
          { userId: user._id },
          {
            userId: user._id,
            gender: u.gender,
            bloodGroup: u.bloodGroup,
            allergies: ["Penicillin"],
            chronicConditions: ["Hypertension"],
          },
          { upsert: true }
        );
      }
    }
    logger.info("Seeded demo administrative, reception, and patient accounts.");

    // 3. Seed 30 Doctors with Realistic Profiles & Availability Rules
    const doctorProfiles = [
      {
        name: "Dr. Rajesh K. Sharma",
        email: "rajesh.sharma@medicare360.local",
        deptSlug: "cardiology",
        spec: "Senior Interventional Cardiologist",
        qual: "MBBS, MD, DM (Cardiology)",
        exp: 18,
        fee: 1200,
        img: "/seed-images/D1.png",
        bio: "Renowned cardiologist with 18+ years of experience in angioplasty and cardiac preventive healthcare.",
      },
      {
        name: "Dr. Ananya Iyer",
        email: "ananya.iyer@medicare360.local",
        deptSlug: "cardiology",
        spec: "Pediatric Cardiologist",
        qual: "MBBS, MD, FACC",
        exp: 12,
        fee: 1000,
        img: "/seed-images/D2.png",
        bio: "Expert in congenital heart diseases and pediatric cardiac interventions.",
      },
      {
        name: "Dr. Vikramaditya Rathore",
        email: "vikram.rathore@medicare360.local",
        deptSlug: "cardiology",
        spec: "Electrophysiologist",
        qual: "MBBS, MD, DNB",
        exp: 14,
        fee: 1100,
        img: "/seed-images/D3.png",
        bio: "Specialist in pacemaker implantations and heart rhythm management.",
      },
      {
        name: "Dr. Sunita Deshmukh",
        email: "sunita.deshmukh@medicare360.local",
        deptSlug: "cardiology",
        spec: "Non-Invasive Cardiologist",
        qual: "MBBS, MD (Medicine), PGDCC",
        exp: 10,
        fee: 800,
        img: "/seed-images/D4.png",
        bio: "Focuses on early detection of coronary artery disease, stress echocardiography, and lipid disorders.",
      },

      {
        name: "Dr. Siddharth Malhotra",
        email: "siddharth.m@medicare360.local",
        deptSlug: "neurology",
        spec: "Consultant Neurologist",
        qual: "MBBS, MD, DM (Neurology)",
        exp: 15,
        fee: 1300,
        img: "/seed-images/D5.png",
        bio: "Comprehensive treatment of migraine, epilepsy, stroke rehabilitation, and neuromuscular disorders.",
      },
      {
        name: "Dr. Preeti Sen",
        email: "preeti.sen@medicare360.local",
        deptSlug: "neurology",
        spec: "Neuro-Oncologist & Neurologist",
        qual: "MBBS, DNB (Neuro)",
        exp: 11,
        fee: 1100,
        img: "/seed-images/D6.png",
        bio: "Specialized in neurodegenerative diseases, Parkinson's care, and cognitive impairment.",
      },
      {
        name: "Dr. Arvind Swaminathan",
        email: "arvind.s@medicare360.local",
        deptSlug: "neurology",
        spec: "Stroke Specialist",
        qual: "MBBS, MD, DM",
        exp: 16,
        fee: 1400,
        img: "/seed-images/D7.png",
        bio: "Emergency acute stroke management and interventional neurovascular therapies.",
      },

      {
        name: "Dr. Rakesh Mehra",
        email: "rakesh.mehra@medicare360.local",
        deptSlug: "orthopedics",
        spec: "Joint Replacement Surgeon",
        qual: "MBBS, MS (Ortho), MCh",
        exp: 20,
        fee: 1200,
        img: "/seed-images/D8.png",
        bio: "Pioneer in robotic knee and hip replacements with over 3,000 successful surgeries.",
      },
      {
        name: "Dr. Shalini Gupta",
        email: "shalini.gupta@medicare360.local",
        deptSlug: "orthopedics",
        spec: "Arthroscopy & Sports Medicine",
        qual: "MBBS, MS (Ortho), Fellowship (Germany)",
        exp: 9,
        fee: 900,
        img: "/seed-images/D9.png",
        bio: "Treating ligament tears (ACL/PCL), shoulder dislocations, and athletic sports injuries.",
      },
      {
        name: "Dr. Tarun Nambiar",
        email: "tarun.n@medicare360.local",
        deptSlug: "orthopedics",
        spec: "Spine Care Specialist",
        qual: "MBBS, MS, FNB (Spine)",
        exp: 13,
        fee: 1150,
        img: "/seed-images/D10.png",
        bio: "Minimally invasive spine surgeries, slip disc treatment, and postural correction.",
      },
      {
        name: "Dr. Deepa Kulkarni",
        email: "deepa.k@medicare360.local",
        deptSlug: "orthopedics",
        spec: "Pediatric Orthopedic Surgeon",
        qual: "MBBS, MS (Ortho)",
        exp: 8,
        fee: 850,
        img: "/seed-images/D11.png",
        bio: "Corrective therapies for childhood deformities, clubfoot, and bone fractures.",
      },

      {
        name: "Dr. Amitav Ghosh",
        email: "amitav.ghosh@medicare360.local",
        deptSlug: "pediatrics",
        spec: "Senior Pediatrician",
        qual: "MBBS, MD (Pediatrics), DCH",
        exp: 17,
        fee: 800,
        img: "/seed-images/D12.png",
        bio: "Compassionate child healthcare, newborn wellness, and childhood infectious disease management.",
      },
      {
        name: "Dr. Neha Bhasin",
        email: "neha.bhasin@medicare360.local",
        deptSlug: "pediatrics",
        spec: "Neonatologist",
        qual: "MBBS, MD, Fellowship Neonatology",
        exp: 10,
        fee: 950,
        img: "/seed-images/HD1.png",
        bio: "Critical care specialist for premature infants, neonatal nutrition, and growth milestones.",
      },
      {
        name: "Dr. Rohit Joshi",
        email: "rohit.joshi@medicare360.local",
        deptSlug: "pediatrics",
        spec: "Child Pulmonologist",
        qual: "MBBS, DCH, DNB",
        exp: 11,
        fee: 900,
        img: "/seed-images/HD2.png",
        bio: "Expert in pediatric asthma, chronic cough, and childhood allergies.",
      },

      {
        name: "Dr. Tanvi Parekh",
        email: "tanvi.parekh@medicare360.local",
        deptSlug: "dermatology",
        spec: "Consultant Dermatologist & Cosmetologist",
        qual: "MBBS, MD (DVL)",
        exp: 11,
        fee: 900,
        img: "/seed-images/HD3.png",
        bio: "Expert in acne treatment, psoriasis, eczema, anti-aging therapies, and chemical peels.",
      },
      {
        name: "Dr. Harish Chawla",
        email: "harish.c@medicare360.local",
        deptSlug: "dermatology",
        spec: "Dermato-Surgeon",
        qual: "MBBS, DVD, FAAD",
        exp: 14,
        fee: 1000,
        img: "/seed-images/HD4.png",
        bio: "Advanced vitiligo surgery, scar revision, and mole excision.",
      },
      {
        name: "Dr. Sneha Pillai",
        email: "sneha.pillai@medicare360.local",
        deptSlug: "dermatology",
        spec: "Trichologist & Dermatologist",
        qual: "MBBS, MD (Skin)",
        exp: 7,
        fee: 750,
        img: "/seed-images/HD5.png",
        bio: "Specialized in hair loss disorders, scalp conditions, and PRP therapies.",
      },

      {
        name: "Dr. Manoj Kumar Varma",
        email: "manoj.varma@medicare360.local",
        deptSlug: "general-medicine",
        spec: "Physician & Diabetologist",
        qual: "MBBS, MD (General Medicine)",
        exp: 22,
        fee: 700,
        img: "/seed-images/HD6.png",
        bio: "Senior family physician specializing in complex diabetes management, hypertension, and fever.",
      },
      {
        name: "Dr. Priyanka Bose",
        email: "priyanka.bose@medicare360.local",
        deptSlug: "general-medicine",
        spec: "Internal Medicine Consultant",
        qual: "MBBS, DNB (Medicine)",
        exp: 9,
        fee: 650,
        img: "/seed-images/HD7.png",
        bio: "Holistic primary care, lifestyle disease reversals, and preventive geriatric care.",
      },
      {
        name: "Dr. Varun Sood",
        email: "varun.sood@medicare360.local",
        deptSlug: "general-medicine",
        spec: "Infectious Disease Specialist",
        qual: "MBBS, MD, FICP",
        exp: 13,
        fee: 800,
        img: "/seed-images/HD8.png",
        bio: "Dengue, malaria, typhoid, and post-viral recovery care specialist.",
      },
      {
        name: "Dr. Meenakshi Sundaram",
        email: "meenakshi.s@medicare360.local",
        deptSlug: "general-medicine",
        spec: "Consultant Physician",
        qual: "MBBS, MD",
        exp: 15,
        fee: 750,
        img: "/seed-images/D1.png",
        bio: "Expertise in thyroid disorders, obesity management, and metabolic syndrome.",
      },

      {
        name: "Dr. Ritu Choudhary",
        email: "ritu.c@medicare360.local",
        deptSlug: "gynecology",
        spec: "Senior Obstetrician & Gynaecologist",
        qual: "MBBS, MS (OBG), FICOG",
        exp: 19,
        fee: 1100,
        img: "/seed-images/D2.png",
        bio: "High-risk pregnancy care, painless deliveries, and laparoscopic gynecological surgeries.",
      },
      {
        name: "Dr. Shruti Agrawal",
        email: "shruti.a@medicare360.local",
        deptSlug: "gynecology",
        spec: "Infertility Specialist",
        qual: "MBBS, DGO, DNB",
        exp: 12,
        fee: 1000,
        img: "/seed-images/D3.png",
        bio: "PCOS/PCOD treatment, reproductive endocrinology, and fertility counseling.",
      },
      {
        name: "Dr. Vandana Rao",
        email: "vandana.rao@medicare360.local",
        deptSlug: "gynecology",
        spec: "Laparoscopic Surgeon (Gynae)",
        qual: "MBBS, MS (OBG)",
        exp: 14,
        fee: 1050,
        img: "/seed-images/D4.png",
        bio: "Minimally invasive hysterectomy, ovarian cyst removal, and fibroid treatments.",
      },

      {
        name: "Dr. Alok Nath Mukherjee",
        email: "alok.mukherjee@medicare360.local",
        deptSlug: "ophthalmology",
        spec: "Cataract & Refractive Surgeon",
        qual: "MBBS, MS (Ophthalmology), FRCS",
        exp: 21,
        fee: 900,
        img: "/seed-images/D5.png",
        bio: "Micro-incision cataract surgeries, blade-less LASIK, and presbyopia corrections.",
      },
      {
        name: "Dr. Divya Chandran",
        email: "divya.c@medicare360.local",
        deptSlug: "ophthalmology",
        spec: "Glaucoma & Cornea Specialist",
        qual: "MBBS, DO, DNB",
        exp: 11,
        fee: 800,
        img: "/seed-images/D6.png",
        bio: "Early diagnosis and surgical management of glaucoma and corneal dystrophies.",
      },
      {
        name: "Dr. Prateek Singhania",
        email: "prateek.s@medicare360.local",
        deptSlug: "ophthalmology",
        spec: "Retina Specialist",
        qual: "MBBS, MS, Fellowship Vitreo-Retina",
        exp: 13,
        fee: 950,
        img: "/seed-images/D7.png",
        bio: "Diabetic retinopathy screening, macular degeneration management, and retinal lasers.",
      },

      {
        name: "Dr. Geeta Krishnan",
        email: "geeta.k@medicare360.local",
        deptSlug: "pediatrics",
        spec: "Pediatric Cardiologist",
        qual: "MBBS, MD, DM",
        exp: 16,
        fee: 1100,
        img: "/seed-images/D8.png",
        bio: "Specialized pediatric echocardiography and heart defect management in children.",
      },
      {
        name: "Dr. Sameer Kapoor",
        email: "sameer.k@medicare360.local",
        deptSlug: "orthopedics",
        spec: "Orthopedic Trauma Surgeon",
        qual: "MBBS, MS (Ortho)",
        exp: 12,
        fee: 900,
        img: "/seed-images/D9.png",
        bio: "Complex bone fracture reconstructions, pelvis injuries, and sports trauma.",
      },
      {
        name: "Dr. Fatima Sheikh",
        email: "fatima.s@medicare360.local",
        deptSlug: "dermatology",
        spec: "Clinical Dermatologist",
        qual: "MBBS, MD (DVL)",
        exp: 8,
        fee: 700,
        img: "/seed-images/D10.png",
        bio: "Autoimmune skin diseases, vitiligo phototherapy, and pediatric dermatology.",
      },
    ];

    for (const d of doctorProfiles) {
      const user = await User.findOneAndUpdate(
        { email: d.email },
        {
          email: d.email,
          fullName: d.name,
          passwordHash: defaultPasswordHash,
          role: UserRole.DOCTOR,
          isVerified: true,
          status: "ACTIVE",
        },
        { upsert: true, new: true }
      );

      const deptId = departmentMap.get(d.deptSlug);
      if (!deptId) continue;

      const doctor = await Doctor.findOneAndUpdate(
        { userId: user._id },
        {
          userId: user._id,
          departmentId: deptId,
          specialization: d.spec,
          qualifications: d.qual,
          experienceYears: d.exp,
          consultationFee: d.fee,
          languages: ["English", "Hindi"],
          bio: d.bio,
          slotDurationMin: 30,
          rating: { average: 4.8, count: 24 },
          imageUrl: d.img,
          isActive: true,
        },
        { upsert: true, new: true }
      );

      // Seed Weekly Availability Rules (Mon - Fri: 09:00 - 13:00 and 14:00 - 17:00, Sat: 09:00 - 13:00)
      const rules = [
        // Monday (1) to Friday (5)
        ...[1, 2, 3, 4, 5].flatMap((weekday) => [
          {
            doctorId: doctor._id,
            weekday,
            startTime: "09:00",
            endTime: "13:00",
            mode: "IN_PERSON" as const,
          },
          {
            doctorId: doctor._id,
            weekday,
            startTime: "14:00",
            endTime: "17:00",
            mode: "IN_PERSON" as const,
          },
        ]),
        // Saturday (6)
        {
          doctorId: doctor._id,
          weekday: 6,
          startTime: "09:00",
          endTime: "13:00",
          mode: "IN_PERSON" as const,
        },
      ];

      await AvailabilityRule.deleteMany({ doctorId: doctor._id });
      await AvailabilityRule.insertMany(rules);
    }
    logger.info(`Seeded ${doctorProfiles.length} doctors with schedules.`);

    // 4. Seed 10 Health Packages
    const packageData = [
      {
        name: "Full Body Health Checkup",
        slug: "full-body-checkup",
        price: 1999,
        img: "/seed-images/S1.png",
        desc: "Complete assessment of vital organs including CBC, Liver, Kidney, Lipid profiles, Thyroid, and Urine routine.",
        instructions: [
          "Fast for 10-12 hours before test",
          "Water intake is permitted",
          "Avoid strenuous exercise 24 hrs prior",
        ],
      },
      {
        name: "Comprehensive Cardiac Wellness",
        slug: "cardiac-wellness",
        price: 2999,
        img: "/seed-images/S2.png",
        desc: "Cardiovascular evaluation with ECG, 2D Echo, Lipid Profile, Blood Sugar, and Cardiologist consultation.",
        instructions: ["12-hour overnight fasting required", "Wear comfortable clothing for ECG"],
      },
      {
        name: "Diabetes Reversal & Care Profile",
        slug: "diabetes-care",
        price: 1499,
        img: "/seed-images/S3.png",
        desc: "Detailed glycemic status analysis including HbA1c, Fasting Blood Sugar, Post-Prandial Glucose, Kidney Function, and Urine Microalbumin.",
        instructions: [
          "Fasting blood draw required",
          "Second blood draw exactly 2 hours after breakfast",
        ],
      },
      {
        name: "Senior Citizen Wellness (Male/Female)",
        slug: "senior-citizen-wellness",
        price: 2499,
        img: "/seed-images/S4.png",
        desc: "Tailored health profiling for individuals above 60 with bone density screening, PSA/Mammography guidance, cardiac, and kidney checks.",
        instructions: ["Fasting for 10 hours required", "Bring current medication list"],
      },
      {
        name: "Women's Comprehensive Wellness",
        slug: "womens-wellness",
        price: 2199,
        img: "/seed-images/S5.png",
        desc: "Holistic female wellness with Pelvic Ultrasound, Thyroid profile, Complete Hemogram, Vitamin D3, B12, and Gynecologist consult.",
        instructions: ["Full bladder needed for pelvic ultrasound", "Fast for 8-10 hours"],
      },
      {
        name: "Executive Health Screen",
        slug: "executive-health",
        price: 3999,
        img: "/seed-images/S6.png",
        desc: "Premium executive package covering 80+ blood parameters, Chest X-ray, Ultrasound Abdomen, ECG, and multi-specialist review.",
        instructions: [
          "12-hour fasting required",
          "Do not take morning medications without prior consult",
        ],
      },
      {
        name: "Basic Health Screen",
        slug: "basic-health",
        price: 799,
        img: "/seed-images/S7.png",
        desc: "Essential health baseline checkup featuring CBC, Blood Glucose, ESR, Blood Grouping, and General Physician consultation.",
        instructions: ["Fast for 8 hours"],
      },
      {
        name: "Thyroid & Metabolic Health",
        slug: "thyroid-care",
        price: 999,
        img: "/seed-images/S8.png",
        desc: "Comprehensive Thyroid profile (T3, T4, TSH) combined with Lipid Panel and HbA1c to assess metabolism and endocrine balance.",
        instructions: ["Early morning fasting blood sample recommended"],
      },
      {
        name: "Healthy Liver & Digestive Profile",
        slug: "healthy-liver",
        price: 1299,
        img: "/seed-images/S1.png",
        desc: "Hepatic function evaluation with Bilirubin, SGOT, SGPT, Alkaline Phosphatase, Total Proteins, and Hepatitis screening.",
        instructions: ["10-hour fasting required", "Avoid alcohol for 48 hours prior"],
      },
      {
        name: "Child Growth & Immunity Panel",
        slug: "child-wellness",
        price: 1199,
        img: "/seed-images/S2.png",
        desc: "Pediatric wellness package measuring hemoglobin, calcium, iron reserves, vitamins D and B12, and Pediatrician physical assessment.",
        instructions: ["Comfortable light clothing for the child", "No fasting necessary"],
      },
    ];

    for (const p of packageData) {
      await Package.findOneAndUpdate(
        { slug: p.slug },
        {
          name: p.name,
          slug: p.slug,
          price: p.price,
          description: p.desc,
          instructions: p.instructions,
          imageUrl: p.img,
          departmentId: departmentMap.get("general-medicine") || null,
          isActive: true,
        },
        { upsert: true }
      );
    }
    logger.info(`Seeded ${packageData.length} health packages.`);

    // 5. Seed 40 Medicines
    const medicineCatalogue = [
      {
        name: "Paracetamol",
        genericName: "Acetaminophen",
        drugClass: "Analgesic",
        form: "TABLET" as const,
        strength: "650mg",
      },
      {
        name: "Amoxicillin",
        genericName: "Amoxicillin",
        drugClass: "Penicillin Antibiotic",
        form: "CAPSULE" as const,
        strength: "500mg",
      },
      {
        name: "Metformin",
        genericName: "Metformin Hydrochloride",
        drugClass: "Biguanide Antidiabetic",
        form: "TABLET" as const,
        strength: "500mg",
      },
      {
        name: "Atorvastatin",
        genericName: "Atorvastatin Calcium",
        drugClass: "HMG-CoA Reductase Inhibitor",
        form: "TABLET" as const,
        strength: "20mg",
      },
      {
        name: "Amlodipine",
        genericName: "Amlodipine Besylate",
        drugClass: "Calcium Channel Blocker",
        form: "TABLET" as const,
        strength: "5mg",
      },
      {
        name: "Azithromycin",
        genericName: "Azithromycin",
        drugClass: "Macrolide Antibiotic",
        form: "TABLET" as const,
        strength: "500mg",
      },
      {
        name: "Omeprazole",
        genericName: "Omeprazole",
        drugClass: "Proton Pump Inhibitor",
        form: "CAPSULE" as const,
        strength: "20mg",
      },
      {
        name: "Pantoprazole",
        genericName: "Pantoprazole Sodium",
        drugClass: "Proton Pump Inhibitor",
        form: "TABLET" as const,
        strength: "40mg",
      },
      {
        name: "Losartan",
        genericName: "Losartan Potassium",
        drugClass: "Angiotensin II Receptor Blocker",
        form: "TABLET" as const,
        strength: "50mg",
      },
      {
        name: "Ciprofloxacin",
        genericName: "Ciprofloxacin",
        drugClass: "Fluoroquinolone Antibiotic",
        form: "TABLET" as const,
        strength: "500mg",
      },
      {
        name: "Ibuprofen",
        genericName: "Ibuprofen",
        drugClass: "NSAID",
        form: "TABLET" as const,
        strength: "400mg",
      },
      {
        name: "Diclofenac",
        genericName: "Diclofenac Sodium",
        drugClass: "NSAID",
        form: "TABLET" as const,
        strength: "50mg",
      },
      {
        name: "Cetirizine",
        genericName: "Cetirizine Dihydrochloride",
        drugClass: "Antihistamine",
        form: "TABLET" as const,
        strength: "10mg",
      },
      {
        name: "Levocetirizine",
        genericName: "Levocetirizine",
        drugClass: "Antihistamine",
        form: "TABLET" as const,
        strength: "5mg",
      },
      {
        name: "Telmisartan",
        genericName: "Telmisartan",
        drugClass: "Angiotensin II Receptor Blocker",
        form: "TABLET" as const,
        strength: "40mg",
      },
      {
        name: "Metoprolol",
        genericName: "Metoprolol Succinate",
        drugClass: "Beta-Blocker",
        form: "TABLET" as const,
        strength: "25mg",
      },
      {
        name: "Clopidogrel",
        genericName: "Clopidogrel Bisulfate",
        drugClass: "Antiplatelet",
        form: "TABLET" as const,
        strength: "75mg",
      },
      {
        name: "Aspirin",
        genericName: "Acetylsalicylic Acid",
        drugClass: "Antiplatelet",
        form: "TABLET" as const,
        strength: "75mg",
      },
      {
        name: "Montelukast",
        genericName: "Montelukast Sodium",
        drugClass: "Leukotriene Receptor Antagonist",
        form: "TABLET" as const,
        strength: "10mg",
      },
      {
        name: "Doxycycline",
        genericName: "Doxycycline Hyclate",
        drugClass: "Tetracycline Antibiotic",
        form: "CAPSULE" as const,
        strength: "100mg",
      },
      {
        name: "Levothyroxine",
        genericName: "Levothyroxine Sodium",
        drugClass: "Thyroid Hormone",
        form: "TABLET" as const,
        strength: "50mcg",
      },
      {
        name: "Glimepiride",
        genericName: "Glimepiride",
        drugClass: "Sulfonylurea Antidiabetic",
        form: "TABLET" as const,
        strength: "1mg",
      },
      {
        name: "Sitagliptin",
        genericName: "Sitagliptin Phosphate",
        drugClass: "DPP-4 Inhibitor",
        form: "TABLET" as const,
        strength: "50mg",
      },
      {
        name: "Ranitidine",
        genericName: "Ranitidine Hydrochloride",
        drugClass: "H2 Blocker",
        form: "TABLET" as const,
        strength: "150mg",
      },
      {
        name: "Ondansetron",
        genericName: "Ondansetron",
        drugClass: "5-HT3 Receptor Antagonist",
        form: "TABLET" as const,
        strength: "4mg",
      },
      {
        name: "Tramadol",
        genericName: "Tramadol Hydrochloride",
        drugClass: "Opioid Analgesic",
        form: "TABLET" as const,
        strength: "50mg",
      },
      {
        name: "Gabapentin",
        genericName: "Gabapentin",
        drugClass: "Anticonvulsant / Neuropathic",
        form: "CAPSULE" as const,
        strength: "300mg",
      },
      {
        name: "Pregabalin",
        genericName: "Pregabalin",
        drugClass: "Anticonvulsant / Neuropathic",
        form: "CAPSULE" as const,
        strength: "75mg",
      },
      {
        name: "Prednisolone",
        genericName: "Prednisolone",
        drugClass: "Corticosteroid",
        form: "TABLET" as const,
        strength: "10mg",
      },
      {
        name: "Hydrochlorothiazide",
        genericName: "Hydrochlorothiazide",
        drugClass: "Thiazide Diuretic",
        form: "TABLET" as const,
        strength: "12.5mg",
      },
      {
        name: "Furosemide",
        genericName: "Furosemide",
        drugClass: "Loop Diuretic",
        form: "TABLET" as const,
        strength: "40mg",
      },
      {
        name: "Spironolactone",
        genericName: "Spironolactone",
        drugClass: "Potassium-Sparing Diuretic",
        form: "TABLET" as const,
        strength: "25mg",
      },
      {
        name: "Enalapril",
        genericName: "Enalapril Maleate",
        drugClass: "ACE Inhibitor",
        form: "TABLET" as const,
        strength: "5mg",
      },
      {
        name: "Salbutamol",
        genericName: "Albuterol Sulfate",
        drugClass: "Beta-2 Agonist Bronchodilator",
        form: "SYRUP" as const,
        strength: "2mg/5ml",
      },
      {
        name: "Budesonide",
        genericName: "Budesonide",
        drugClass: "Inhaled Corticosteroid",
        form: "DROPS" as const,
        strength: "0.5mg/2ml",
      },
      {
        name: "Rosuvastatin",
        genericName: "Rosuvastatin Calcium",
        drugClass: "HMG-CoA Reductase Inhibitor",
        form: "TABLET" as const,
        strength: "10mg",
      },
      {
        name: "Warfarin",
        genericName: "Warfarin Sodium",
        drugClass: "Anticoagulant",
        form: "TABLET" as const,
        strength: "2mg",
      },
      {
        name: "Cefixime",
        genericName: "Cefixime Trihydrate",
        drugClass: "Cephalosporin Antibiotic",
        form: "TABLET" as const,
        strength: "200mg",
      },
      {
        name: "Augmentin",
        genericName: "Amoxicillin and Clavulanate",
        drugClass: "Penicillin Antibiotic",
        form: "TABLET" as const,
        strength: "625mg",
      },
      {
        name: "Dexamethasone",
        genericName: "Dexamethasone",
        drugClass: "Corticosteroid",
        form: "TABLET" as const,
        strength: "4mg",
      },
    ];

    for (const m of medicineCatalogue) {
      await Medicine.findOneAndUpdate({ name: m.name }, { ...m, isActive: true }, { upsert: true });
    }
    logger.info(`Seeded ${medicineCatalogue.length} medicines in clinical catalogue.`);

    // 6. Seed Drug Interactions Matrix
    const interactionData = [
      {
        drugClassA: "NSAID",
        drugClassB: "Anticoagulant",
        severity: "MAJOR" as const,
        note: "Concomitant use significantly elevates the risk of severe gastrointestinal and systemic bleeding.",
      },
      {
        drugClassA: "NSAID",
        drugClassB: "Antiplatelet",
        severity: "MAJOR" as const,
        note: "Synergistic inhibition of platelets increases gastrointestinal hemorrhage risk.",
      },
      {
        drugClassA: "ACE Inhibitor",
        drugClassB: "Potassium-Sparing Diuretic",
        severity: "MAJOR" as const,
        note: "Severe risk of hyperkalemia; monitor serum potassium regularly.",
      },
      {
        drugClassA: "HMG-CoA Reductase Inhibitor",
        drugClassB: "Macrolide Antibiotic",
        severity: "MAJOR" as const,
        note: "Macrolides inhibit statin metabolism, increasing risk of rhabdomyolysis and myopathy.",
      },
      {
        drugClassA: "Beta-Blocker",
        drugClassB: "Calcium Channel Blocker",
        severity: "MODERATE" as const,
        note: "Potential additive negative inotropic and chronotropic effects resulting in bradycardia.",
      },
      {
        drugClassA: "Fluoroquinolone Antibiotic",
        drugClassB: "NSAID",
        severity: "MODERATE" as const,
        note: "May enhance the central nervous system stimulant and convulsive effects.",
      },
      {
        drugClassA: "Penicillin Antibiotic",
        drugClassB: "Tetracycline Antibiotic",
        severity: "MINOR" as const,
        note: "Bacteriostatic drugs may interfere with the bactericidal effect of penicillins.",
      },
    ];

    for (const inter of interactionData) {
      await Interaction.findOneAndUpdate(
        { drugClassA: inter.drugClassA, drugClassB: inter.drugClassB },
        inter,
        { upsert: true }
      );
    }
    logger.info(`Seeded ${interactionData.length} drug-drug interaction pairs.`);

    logger.info("MediCare 360 catalogue seeding completed successfully!");
  } finally {
    await disconnectDatabase();
  }
}

seedCatalogue().catch((err) => {
  logger.error({ err }, "Catalogue seeding failed");
  process.exit(1);
});

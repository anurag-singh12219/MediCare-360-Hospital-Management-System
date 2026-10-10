import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { UserRole } from "@medicare360/shared";
import { logger } from "../config/logger.js";

async function seedAdmin(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@medicare360.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@123456";

  await connectDatabase();

  try {
    const existingAdmin = await User.findOne({ email: adminEmail.toLowerCase() });
    if (existingAdmin) {
      logger.info(`Admin user with email ${adminEmail} already exists.`);
      return;
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(adminPassword, salt);

    await User.create({
      email: adminEmail.toLowerCase(),
      fullName: "System Administrator",
      passwordHash,
      role: UserRole.ADMIN,
      isVerified: true,
      status: "ACTIVE",
    });

    logger.info(`Admin user successfully seeded: ${adminEmail}`);
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin().catch((err) => {
  logger.error({ err }, "Admin seeding failed");
  process.exit(1);
});

import { AuditLog, IAuditLog } from "./audit.model.js";
import { logger } from "../../config/logger.js";

export class AuditService {
  static async log(entry: Partial<IAuditLog>): Promise<void> {
    try {
      await AuditLog.create({
        ...entry,
        at: entry.at || new Date(),
      });
    } catch (error) {
      logger.error({ error, entry }, "Failed to write audit log entry");
    }
  }
}

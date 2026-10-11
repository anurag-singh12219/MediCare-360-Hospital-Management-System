import { logger } from "../../../config/logger.js";

export interface ISmsProvider {
  sendSms(to: string, message: string): Promise<boolean>;
}

export class MockSmsProvider implements ISmsProvider {
  async sendSms(to: string, message: string): Promise<boolean> {
    logger.info({ to, message }, "[MOCK SMS SENT]");
    return true;
  }
}

export const smsProvider: ISmsProvider = new MockSmsProvider();

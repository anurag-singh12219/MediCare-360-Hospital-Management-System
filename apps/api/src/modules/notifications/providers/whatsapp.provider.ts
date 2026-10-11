import { logger } from "../../../config/logger.js";

export interface IWhatsAppProvider {
  sendWhatsApp(to: string, template: string, params: Record<string, unknown>): Promise<boolean>;
}

export class MockWhatsAppProvider implements IWhatsAppProvider {
  async sendWhatsApp(
    to: string,
    template: string,
    params: Record<string, unknown>
  ): Promise<boolean> {
    logger.info({ to, template, params }, "[MOCK WHATSAPP SENT]");
    return true;
  }
}

export const whatsAppProvider: IWhatsAppProvider = new MockWhatsAppProvider();

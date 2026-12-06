import type { NotificationType } from "@prisma/client";
import { prisma } from "../prisma";

export interface NotificationChannelStatus {
  inApp: boolean;
  emailConfigured: boolean;
  whatsappConfigured: boolean;
}

export function getNotificationChannelStatus(): NotificationChannelStatus {
  return {
    inApp: true,
    emailConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
    whatsappConfigured: Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN),
  };
}

export async function dispatchNotification(params: {
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  linkUrl?: string;
}): Promise<void> {
  await prisma.notification.create({
    data: {
      userId: params.userId,
      title: params.title,
      message: params.message,
      type: params.type,
      linkUrl: params.linkUrl ?? null,
    },
  });

  // Modular hooks for SMTP Email & WhatsApp when credentials are configured
  // Intentionally left as clean no-ops until provider credentials are supplied
}

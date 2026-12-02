import "server-only";
import { notify } from "@/lib/notify";
import { listSupportRecipients } from "@/lib/db/support";

type StaffNotification = {
  ticketId: string; messageId: string; authorId: string; title: string; subject: string; from: string;
};

type CustomerNotification = {
  customerId: string; ticketId: string; messageId: string; subject: string; body: string;
};

export class SupportNotificationService {
  constructor(
    private readonly recipientLoader: typeof listSupportRecipients = listSupportRecipients,
    private readonly notifier: typeof notify = notify,
  ) {}

  async notifyStaff(input: StaffNotification): Promise<void> {
    const ids = (await this.recipientLoader()).filter((id) => id !== input.authorId);
    await Promise.allSettled(
      ids.map((id) =>
        this.notifier(id, {
          id: `support-${input.messageId}-${id}`,
          category: "system",
          title: input.title,
          body: `${input.from}: ${input.subject}`,
          url: `/admin/support/${input.ticketId}`,
        }),
      ),
    );
  }

  async notifyCustomerOfReply(input: CustomerNotification): Promise<void> {
    await this.notifier(input.customerId, {
      id: `support-${input.messageId}`,
      category: "system",
      title: "Support replied to your ticket",
      body: `${input.subject}\n\n${this.excerpt(input.body)}`,
      url: `/dashboard/support/${input.ticketId}`,
    });
  }

  private excerpt(text: string, max = 200): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }
}

const supportNotificationService = new SupportNotificationService();

export async function notifyStaff(input: StaffNotification): Promise<void> {
  return supportNotificationService.notifyStaff(input);
}

export async function notifyCustomerOfReply(input: CustomerNotification): Promise<void> {
  return supportNotificationService.notifyCustomerOfReply(input);
}

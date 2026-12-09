import { write, db } from './store';
import { uid, nowISO } from './utils';

export interface MailMessage {
  to: string;
  subject: string;
  body: string;
}

export interface Mailer {
  send(msg: MailMessage): Promise<void>;
}

/** Development mailer: writes to an in-app outbox collection and the console. No network I/O. */
export class OutboxMailer implements Mailer {
  async send(msg: MailMessage): Promise<void> {
    write((d) => {
      d.outbox.push({
        id: uid('msg'),
        to: msg.to,
        subject: msg.subject,
        body: msg.body,
        createdAt: nowISO(),
      });
    });
    console.info('[outbox]', msg.to, msg.subject);
  }
}

let configured: Mailer | null = null;

export function setMailer(m: Mailer | null) {
  configured = m;
}

export function getMailer(): Mailer {
  return configured ?? new OutboxMailer();
}

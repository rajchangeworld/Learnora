import { isTest } from '../config/env.js';
import { logger } from './logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** Machine-readable tag, useful in tests and for analytics. */
  template: 'password_reset' | 'guardian_consent' | 'deletion_request';
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/**
 * Development mailer: prints the email (including links) to the server log.
 * Replace with a real provider (Amazon SES, Resend, SMTP…) by implementing
 * `Mailer` and calling `setMailer()` at boot — callers don't change.
 */
class ConsoleMailer implements Mailer {
  async send(m: MailMessage) {
    logger.info(`✉️  Email to ${m.to}: ${m.subject}`, { template: m.template, body: m.text });
  }
}

/** Test mailer: keeps messages in memory so tests can read links. */
export class MemoryMailer implements Mailer {
  readonly outbox: MailMessage[] = [];
  async send(m: MailMessage) {
    this.outbox.push(m);
  }
  last(template?: MailMessage['template']) {
    return [...this.outbox].reverse().find((m) => !template || m.template === template);
  }
}

let current: Mailer = isTest ? new MemoryMailer() : new ConsoleMailer();

export function setMailer(mailer: Mailer) {
  current = mailer;
}

export function getMailer(): Mailer {
  return current;
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly smsApiKey: string | undefined;
  private readonly ruSenderApiKey: string | undefined;

  constructor(config: ConfigService) {
    this.smsApiKey = config.get<string>('SMS_RU_API_KEY');
    this.ruSenderApiKey = config.get<string>('RUSENDER_API_KEY');
  }

  async sendSmsCode(phone: string, code: string): Promise<void> {
    if (!this.smsApiKey) {
      this.logger.warn(`[stub] SMS to ${phone}: код ${code}`);
      return;
    }

    const msg = `Ваш код подтверждения: ${code}`;
    const url =
      `https://sms.ru/sms/send` +
      `?api_id=${this.smsApiKey}` +
      `&to=${encodeURIComponent(phone)}` +
      `&msg=${encodeURIComponent(msg)}` +
      `&json=1`;

    try {
      const res = await fetch(url);
      const json = (await res.json()) as { status: string; status_code?: number };
      if (json.status !== 'OK') {
        this.logger.error(`SMS.ru error to ${phone}: status=${json.status} code=${json.status_code}`);
      }
    } catch (err) {
      this.logger.error(`SMS.ru request failed to ${phone}: ${(err as Error).message}`);
    }
  }

  async sendEmailCode(email: string, code: string): Promise<void> {
    if (!this.ruSenderApiKey) {
      this.logger.warn(`[stub] Email to ${email}: код ${code}`);
      return;
    }

    try {
      const res = await fetch('https://api.rusender.ru/api/v1/external-mails/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.ruSenderApiKey,
        },
        body: JSON.stringify({
          mail: {
            to: { email },
            from: { email: 'noreply@miramel.ru', name: 'Мирамэль' },
            subject: 'Код подтверждения',
            previewTitle: `Ваш код: ${code}`,
            params: { code },
          },
          template: { alias: 'auth_code' },
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        this.logger.error(`RuSender error to ${email}: ${res.status} ${text}`);
      }
    } catch (err) {
      this.logger.error(`RuSender request failed to ${email}: ${(err as Error).message}`);
    }
  }

  async sendServiceEmail(params: {
    to: string;
    subject: string;
    templateAlias: string;
    templateParams?: Record<string, string>;
    recipientName?: string;
  }): Promise<void> {
    if (!this.ruSenderApiKey) {
      this.logger.warn(`[stub] Service email to ${params.to}: ${params.subject}`);
      return;
    }

    try {
      const res = await fetch('https://api.rusender.ru/api/v1/external-mails/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.ruSenderApiKey,
        },
        body: JSON.stringify({
          mail: {
            to: { email: params.to, name: params.recipientName },
            from: { email: 'noreply@miramel.ru', name: 'Мирамэль' },
            subject: params.subject,
            params: params.templateParams ?? {},
          },
          template: { alias: params.templateAlias },
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        this.logger.error(`RuSender service email error to ${params.to}: ${res.status} ${text}`);
      }
    } catch (err) {
      this.logger.error(`RuSender service email failed to ${params.to}: ${(err as Error).message}`);
    }
  }
}

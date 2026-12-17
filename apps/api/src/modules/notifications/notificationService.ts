import nodemailer from 'nodemailer';
import webpush from 'web-push';
import type { NotificationChannel } from '@raktmitra/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import type { IRaktMitraRepository } from '../../db/repository.js';
import type { RealtimeBus } from '../../socket/socketServer.js';

export interface NotificationDispatchInput {
  userId: string;
  email?: string;
  phone?: string;
  pushSubscriptionJson?: string | null;
  requestId: string | null;
  waveNumber: number;
  title: string;
  body: string;
  channels: NotificationChannel[];
}

export class NotificationService {
  private readonly transporter: nodemailer.Transporter | null;
  private readonly pushConfigured: boolean;

  constructor(
    private readonly repo: IRaktMitraRepository,
    private readonly realtime: RealtimeBus,
  ) {
    if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      });
    } else {
      this.transporter = null;
    }

    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
      this.pushConfigured = true;
    } else {
      this.pushConfigured = false;
    }
  }

  getProviderCapabilities() {
    return {
      inApp: true,
      emailConfigured: Boolean(this.transporter),
      smsProvider: env.SMS_PROVIDER,
      smsConfigured:
        (env.SMS_PROVIDER === 'twilio' &&
          Boolean(env.SMS_ACCOUNT_SID && env.SMS_AUTH_TOKEN && env.SMS_FROM_NUMBER)) ||
        (env.SMS_PROVIDER === 'webhook' && Boolean(env.SMS_WEBHOOK_URL)),
      webPushConfigured: this.pushConfigured,
    };
  }

  async notifyUser(input: NotificationDispatchInput) {
    const results = [];

    for (const channel of input.channels) {
      const idempotencyKey = `req:${input.requestId ?? 'none'}:user:${input.userId}:wave:${input.waveNumber}:ch:${channel}`;

      if (channel === 'IN_APP') {
        const res = await this.repo.createNotificationIdempotent({
          userId: input.userId,
          requestId: input.requestId,
          channel: 'IN_APP',
          status: 'SENT',
          waveNumber: input.waveNumber,
          idempotencyKey,
          title: input.title,
          body: input.body,
          providerMeta: 'socket-io+db',
        });
        if (res.created) {
          this.realtime.emitToUser(input.userId, 'donor:notified', {
            notificationId: res.record.id,
            requestId: input.requestId,
            waveNumber: input.waveNumber,
            title: input.title,
            body: input.body,
          });
        }
        results.push(res.record);
        continue;
      }

      if (channel === 'EMAIL') {
        if (!this.transporter || !input.email) {
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'EMAIL',
            status: 'SKIPPED_UNCONFIGURED',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: 'SMTP_HOST/SMTP_USER not configured',
          });
          results.push(res.record);
          continue;
        }
        try {
          await this.transporter.sendMail({
            from: env.SMTP_FROM,
            to: input.email,
            subject: input.title,
            text: input.body,
          });
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'EMAIL',
            status: 'SENT',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: 'smtp',
          });
          results.push(res.record);
        } catch (err) {
          logger.warn('Email dispatch failed', {
            error: err instanceof Error ? err.message : String(err),
          });
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'EMAIL',
            status: 'FAILED',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: 'smtp-error',
          });
          results.push(res.record);
        }
        continue;
      }

      if (channel === 'SMS') {
        const smsReady =
          (env.SMS_PROVIDER === 'webhook' && Boolean(env.SMS_WEBHOOK_URL)) ||
          (env.SMS_PROVIDER === 'twilio' &&
            Boolean(env.SMS_ACCOUNT_SID && env.SMS_AUTH_TOKEN && env.SMS_FROM_NUMBER));

        if (!smsReady || !input.phone) {
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'SMS',
            status: 'SKIPPED_UNCONFIGURED',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: `SMS_PROVIDER=${env.SMS_PROVIDER} not configured`,
          });
          results.push(res.record);
          continue;
        }

        try {
          if (env.SMS_PROVIDER === 'webhook' && env.SMS_WEBHOOK_URL) {
            const resp = await fetch(env.SMS_WEBHOOK_URL, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(env.SMS_WEBHOOK_SECRET ? { 'X-Webhook-Secret': env.SMS_WEBHOOK_SECRET } : {}),
              },
              body: JSON.stringify({ to: input.phone, message: `${input.title}: ${input.body}` }),
            });
            if (!resp.ok) throw new Error(`Webhook responded with ${resp.status}`);
          } else if (env.SMS_PROVIDER === 'twilio') {
            const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${env.SMS_ACCOUNT_SID}/Messages.json`;
            const auth = Buffer.from(`${env.SMS_ACCOUNT_SID}:${env.SMS_AUTH_TOKEN}`).toString(
              'base64',
            );
            const params = new URLSearchParams({
              To: input.phone,
              From: env.SMS_FROM_NUMBER,
              Body: `${input.title}: ${input.body}`,
            });
            const resp = await fetch(twilioUrl, {
              method: 'POST',
              headers: {
                Authorization: `Basic ${auth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: params.toString(),
            });
            if (!resp.ok) throw new Error(`Twilio responded with ${resp.status}`);
          }

          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'SMS',
            status: 'SENT',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: env.SMS_PROVIDER,
          });
          results.push(res.record);
        } catch (err) {
          logger.warn('SMS dispatch failed', {
            error: err instanceof Error ? err.message : String(err),
          });
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'SMS',
            status: 'FAILED',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: env.SMS_PROVIDER,
          });
          results.push(res.record);
        }
        continue;
      }

      if (channel === 'PUSH') {
        if (!this.pushConfigured || !input.pushSubscriptionJson) {
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'PUSH',
            status: 'SKIPPED_UNCONFIGURED',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: this.pushConfigured
              ? 'No donor push subscription'
              : 'VAPID keys not configured',
          });
          results.push(res.record);
          continue;
        }
        try {
          const sub = JSON.parse(input.pushSubscriptionJson) as webpush.PushSubscription;
          await webpush.sendNotification(
            sub,
            JSON.stringify({
              title: input.title,
              body: input.body,
              requestId: input.requestId,
            }),
          );
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'PUSH',
            status: 'SENT',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: 'web-push',
          });
          results.push(res.record);
        } catch {
          const res = await this.repo.createNotificationIdempotent({
            userId: input.userId,
            requestId: input.requestId,
            channel: 'PUSH',
            status: 'FAILED',
            waveNumber: input.waveNumber,
            idempotencyKey,
            title: input.title,
            body: input.body,
            providerMeta: 'web-push-error',
          });
          results.push(res.record);
        }
      }
    }

    return results;
  }
}

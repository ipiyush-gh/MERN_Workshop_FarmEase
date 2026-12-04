import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

const dispatchedLog = [];

export const emailClient = {
  async sendOtpEmail({ to, code, ttlMinutes, eventId }) {
    if ((env.emailProvider === 'console' && !env.isProduction) || env.isTest) {
      // Never log OTP in production persistent logs; in dev/test record in-memory test sink or console debug.
      if (env.isTest) {
        dispatchedLog.push({ to, code, sentAt: new Date().toISOString() });
      } else {
        logger.debug('OTP email dispatched via console adapter', { to, ttlMinutes });
        console.info(`[FarmEase Dev Outbox] Verification OTP for ${to}: ${code} (valid ${ttlMinutes}m)`);
      }
      return { delivered: true, provider: 'console' };
    }

    if (env.emailProvider !== 'resend' || !env.emailFrom || !env.resendApiKey) {
      throw new Error('OTP email provider is not configured.');
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': eventId,
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [to],
        subject: 'FarmEase email verification',
        text: `Your FarmEase verification code is ${code}. Enter it in FarmEase to verify your email.`,
      }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`OTP email provider returned HTTP ${response.status}.`);
    return { delivered: true, provider: 'resend' };
  },

  // Exposed strictly for automated tests in memory/test mode
  _getTestSentEmails() {
    return dispatchedLog;
  },

  _clearTestSentEmails() {
    dispatchedLog.length = 0;
  },
};

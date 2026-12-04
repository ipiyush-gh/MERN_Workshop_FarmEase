import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AUDIT_CATEGORIES, OUTBOX_JOB_TYPES, QUEUE_STATES } from '../constants/enums.js';
import { emailClient } from '../integrations/emailClient.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { bookingRepository } from '../repositories/bookingRepository.js';
import { outboxRepository } from '../repositories/outboxRepository.js';
import { procurementRepository } from '../repositories/procurementRepository.js';
import { buildAuditEvent } from '../services/auditHelper.js';
import { decryptOtpForDelivery } from '../utils/crypto.js';

const telemetrySink = [];

async function processReconciliationJob(job) {
  const ctx = { tenantId: job.tenantId };
  const bookingId = job.payload?.bookingId;
  if (!bookingId) return;

  const booking = await bookingRepository.findById(ctx, bookingId);
  if (!booking || booking.state !== QUEUE_STATES.COMPLETED) return;

  const [procurement, payment] = await Promise.all([
    booking.procurementId ? procurementRepository.findProcurementById(ctx, booking.procurementId) : null,
    booking.paymentId ? procurementRepository.findPaymentById(ctx, booking.paymentId) : null,
  ]);

  if (!procurement || !payment) {
    logger.error('Reconciliation integrity breach detected', {
      tenantId: job.tenantId,
      bookingId: booking.id,
      hasProcurement: Boolean(procurement),
      hasPayment: Boolean(payment),
    });

    await auditRepository.append(
      ctx,
      buildAuditEvent({
        tenantId: job.tenantId,
        actorId: 'reconciliation-worker',
        actorName: 'Reconciliation Worker',
        actorRole: 'system',
        centreId: booking.centreId,
        action: 'Reconciliation flagged missing linked record',
        category: AUDIT_CATEGORIES.PROCUREMENT,
        targetId: booking.token,
        reasonOrRef: `procurement=${Boolean(procurement)}, payment=${Boolean(payment)}`,
        requestId: job.id,
        outcome: 'Rejected',
      })
    );
  }
}

export async function processSingleOutboxJob(job) {
  if (!job) return false;

  try {
    if (job.type === OUTBOX_JOB_TYPES.SEND_OTP_EMAIL) {
      const { to, encryptedCode, expiresAt } = job.payload;
      const remainingMs = Date.parse(expiresAt) - Date.now();
      if (!encryptedCode || !(remainingMs > 0)) {
        await outboxRepository.markCompleted(job.id, { to, discardedAt: new Date().toISOString() });
        return true;
      }
      await emailClient.sendOtpEmail({
        to,
        code: decryptOtpForDelivery(encryptedCode, to),
        ttlMinutes: Math.ceil(remainingMs / 60000),
        eventId: job.eventId,
      });
      await outboxRepository.markCompleted(job.id, {
        to: job.payload?.to,
        deliveredAt: new Date().toISOString(),
      });
      return true;
    }

    if (job.type === OUTBOX_JOB_TYPES.ANALYTICS_EVENT) {
      const eventRecord = {
        eventId: job.eventId,
        tenantId: job.tenantId,
        ...job.payload,
      };
      if (env.isTest) {
        telemetrySink.push(eventRecord);
      }
      logger.info('Telemetry event recorded', eventRecord);
      await outboxRepository.markCompleted(job.id);
      return true;
    }

    if (job.type === OUTBOX_JOB_TYPES.RECONCILIATION_CHECK) {
      await processReconciliationJob(job);
      await outboxRepository.markCompleted(job.id);
      return true;
    }

    throw new Error(`Unsupported outbox job type: ${job.type}`);
  } catch (err) {
    const nextStatus = await outboxRepository.markFailedOrQuarantine(job, err?.message);
    logger.warn('Outbox job processing failed', {
      jobId: job.id,
      eventId: job.eventId,
      type: job.type,
      attempts: job.attempts,
      nextStatus,
      error: err?.message,
    });
    return false;
  }
}

export async function drainOutboxOnce(maxBatch = 25) {
  let processed = 0;
  for (let i = 0; i < maxBatch; i += 1) {
    const job = await outboxRepository.claimNextPending();
    if (!job) break;
    await processSingleOutboxJob(job);
    processed += 1;
  }
  return processed;
}

export function startOutboxPoller(intervalMs = env.outboxPollIntervalMs) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await drainOutboxOnce();
    } catch (err) {
      logger.error('Outbox poller tick failed', { error: err?.message });
    } finally {
      running = false;
    }
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();

  return () => clearInterval(timer);
}

export function _getTestTelemetrySink() {
  return telemetrySink;
}

export function _clearTestTelemetrySink() {
  telemetrySink.length = 0;
}

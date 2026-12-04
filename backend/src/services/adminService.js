import { AUDIT_CATEGORIES, OUTBOX_JOB_TYPES, PAYMENT_STATUS } from '../constants/enums.js';
import { toPublicAuditEvent } from '../models/AuditEvent.js';
import { toPublicPayment } from '../models/Payment.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { outboxRepository } from '../repositories/outboxRepository.js';
import { procurementRepository } from '../repositories/procurementRepository.js';
import { runInTransaction } from '../repositories/txManager.js';
import { AppError } from '../utils/AppError.js';
import { generateId } from '../utils/crypto.js';
import { formatNowIST, getDateKeyIST } from '../utils/istTime.js';
import { buildAuditEvent } from './auditHelper.js';

export const adminService = {
  async listPayments({ auth, centreId, status, date, page, limit }) {
    const ctx = { tenantId: auth.tenantId };
    const todayDateKey = getDateKeyIST();
    const { items, total, summary } = await procurementRepository.findPaymentsForAdmin(ctx, {
      centreId,
      status,
      date,
      page,
      limit,
      todayDateKey,
    });

    return {
      payments: items.map(toPublicPayment),
      summary,
      pagination: {
        page,
        limit,
        total,
      },
    };
  },

  async verifyPaymentPaid({ auth, paymentId, expectedVersion, evidenceRef, requestId }) {
    const ctx = { tenantId: auth.tenantId };

    return runInTransaction(async (tx) => {
      const record = await procurementRepository.findPaymentById(ctx, paymentId, tx);
      if (!record) {
        throw AppError.notFound('Payment record not found.');
      }

      // FR-ADM-03: Idempotent replay if already Paid with identical evidenceRef
      if (record.status === PAYMENT_STATUS.PAID) {
        if (record.evidenceRef === evidenceRef) {
          return { replayed: true, payment: toPublicPayment(record) };
        }
        await auditRepository.append(
          ctx,
          buildAuditEvent({
            tenantId: ctx.tenantId,
            actorId: auth.userId,
            actorName: auth.user.name,
            actorRole: auth.role,
            centreId: record.centreId,
            action: 'Conflicting payment update rejected',
            category: AUDIT_CATEGORIES.PAYMENT,
            targetId: record.recordNumber,
            previousState: PAYMENT_STATUS.PAID,
            reasonOrRef: evidenceRef,
            requestId,
            outcome: 'Rejected',
          }),
          tx
        );
        throw AppError.conflict(
          'This record is already verified Paid and locked. Conflicting update rejected.',
          'CONFLICT'
        );
      }

      const nowDate = new Date();
      const nowFull = formatNowIST(nowDate);
      const updated = await procurementRepository.verifyPaymentWithVersion(
        ctx,
        {
          paymentId,
          expectedVersion,
          updates: {
            status: PAYMENT_STATUS.PAID,
            evidenceRef,
            verifiedBy: auth.user.name,
            verifiedAt: nowFull,
            updatedAt: nowFull,
            updatedAtIso: nowDate,
          },
        },
        tx
      );

      if (!updated) {
        throw AppError.conflict(
          'Payment record version conflict. Refresh records and verify before retrying.',
          'CONFLICT'
        );
      }

      await auditRepository.append(
        ctx,
        buildAuditEvent({
          tenantId: ctx.tenantId,
          actorId: auth.userId,
          actorName: auth.user.name,
          actorRole: auth.role,
          centreId: record.centreId,
          action: 'Payment verified as Paid',
          category: AUDIT_CATEGORIES.PAYMENT,
          targetId: record.recordNumber,
          previousState: PAYMENT_STATUS.PENDING,
          newState: PAYMENT_STATUS.PAID,
          reasonOrRef: evidenceRef,
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      await outboxRepository.enqueue(
        ctx,
        {
          eventId: generateId('evt-pay'),
          type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
          payload: {
            event: 'payment_status_updated',
            paymentId: updated.id,
            oldStatus: PAYMENT_STATUS.PENDING,
            newStatus: PAYMENT_STATUS.PAID,
            occurredAt: nowDate.toISOString(),
          },
        },
        tx
      );

      return { replayed: false, payment: toPublicPayment(updated) };
    });
  },

  async listAuditEvents({ auth, category, page, limit }) {
    const ctx = { tenantId: auth.tenantId };
    const { items, total } = await auditRepository.findByTenant(ctx, { category, page, limit });
    return {
      auditEvents: items.map(toPublicAuditEvent),
      pagination: { page, limit, total },
    };
  },
};

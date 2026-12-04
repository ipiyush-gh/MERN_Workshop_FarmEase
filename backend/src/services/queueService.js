import {
  AUDIT_CATEGORIES,
  OUTBOX_JOB_TYPES,
  PAYMENT_STATUS,
  QUEUE_STATES,
  ROLES,
} from '../constants/enums.js';
import { toPublicBooking } from '../models/Booking.js';
import { toPublicCentre } from '../models/Centre.js';
import { toPublicPayment } from '../models/Payment.js';
import { toPublicProcurement } from '../models/Procurement.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { bookingRepository } from '../repositories/bookingRepository.js';
import { centreRepository } from '../repositories/centreRepository.js';
import { outboxRepository } from '../repositories/outboxRepository.js';
import { procurementRepository } from '../repositories/procurementRepository.js';
import { runInTransaction } from '../repositories/txManager.js';
import { AppError } from '../utils/AppError.js';
import { generateId } from '../utils/crypto.js';
import {
  formatNowIST,
  formatShortOfficerName,
  formatTimeOnlyIST,
  getDateKeyIST,
} from '../utils/istTime.js';
import { buildAuditEvent } from './auditHelper.js';

async function runOfficerQueueTransition({
  auth,
  bookingId,
  expectedVersion,
  allowedStates,
  nextState,
  actionLabel,
  buildUpdates,
  reasonOrRef,
  eventName,
  requestId,
}) {
  const ctx = { tenantId: auth.tenantId };

  return runInTransaction(async (tx) => {
    const existing = await bookingRepository.findById(ctx, bookingId, tx);
    if (!existing) {
      throw AppError.notFound('Queue entry not found.');
    }
    if (existing.centreId !== auth.assignedCentreId) {
      await auditRepository.append(
        ctx,
        buildAuditEvent({
          tenantId: ctx.tenantId,
          actorId: auth.userId,
          actorName: auth.user.name,
          actorRole: auth.role,
          centreId: auth.assignedCentreId,
          action: `${actionLabel} denied (cross-centre)`,
          category: AUDIT_CATEGORIES.QUEUE,
          targetId: existing.token,
          requestId,
          outcome: 'Rejected',
        }),
        tx
      );
      throw AppError.forbidden('Queue entry outside assigned centre scope.');
    }

    const nowDate = new Date();
    const nowFull = formatNowIST(nowDate);
    const updates = {
      state: nextState,
      updatedAt: nowFull,
      updatedAtIso: nowDate,
      ...buildUpdates(nowDate, nowFull),
    };

    const updated = await bookingRepository.transitionWithVersion(
      ctx,
      {
        bookingId,
        expectedVersion,
        allowedStates,
        updates,
      },
      tx
    );

    if (!updated) {
      throw AppError.conflict(
        'Queue entry changed by another action or is in an invalid state. Please refresh the queue.',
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
        centreId: existing.centreId,
        action: actionLabel,
        category: AUDIT_CATEGORIES.QUEUE,
        targetId: existing.token,
        previousState: existing.state,
        newState: nextState,
        reasonOrRef,
        requestId,
        outcome: 'Success',
      }),
      tx
    );

    await outboxRepository.enqueue(
      ctx,
      {
        eventId: `queue:${eventName}:${existing.id}:v${updated.version}`,
        type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
        payload: {
          event: eventName,
          entryId: existing.id,
          centreId: existing.centreId,
          newState: nextState,
          ...(reasonOrRef ? { reasonClass: reasonOrRef } : {}),
          occurredAt: nowDate.toISOString(),
        },
      },
      tx
    );

    return toPublicBooking(updated);
  });
}

export const queueService = {
  async getDailyQueue({ auth, dateKey }) {
    const ctx = { tenantId: auth.tenantId };
    const effectiveDateKey = dateKey || getDateKeyIST();
    const centre = await centreRepository.findCentreById(ctx, auth.assignedCentreId);
    if (!centre) {
      throw AppError.forbidden('Assigned procurement centre not found.');
    }

    const [entries, procurements] = await Promise.all([
      bookingRepository.findCentreQueueByDate(ctx, auth.assignedCentreId, effectiveDateKey),
      procurementRepository.findProcurementsScoped(ctx, { centreId: auth.assignedCentreId }),
    ]);

    return {
      centre: toPublicCentre(centre),
      dateKey: effectiveDateKey,
      entries: entries.map(toPublicBooking),
      procurements: procurements.map(toPublicProcurement),
    };
  },

  async callEntry({ auth, bookingId, expectedVersion, requestId }) {
    const entry = await runOfficerQueueTransition({
      auth,
      bookingId,
      expectedVersion,
      allowedStates: [QUEUE_STATES.WAITING],
      nextState: QUEUE_STATES.CALLED,
      actionLabel: 'Queue entry called',
      buildUpdates: (nowDate) => ({ calledAt: formatTimeOnlyIST(nowDate) }),
      eventName: 'queue_called',
      requestId,
    });
    return { entry };
  },

  async startEntry({ auth, bookingId, expectedVersion, requestId }) {
    const entry = await runOfficerQueueTransition({
      auth,
      bookingId,
      expectedVersion,
      allowedStates: [QUEUE_STATES.CALLED],
      nextState: QUEUE_STATES.IN_PROGRESS,
      actionLabel: 'Procurement started',
      buildUpdates: (nowDate) => ({ startedAt: formatTimeOnlyIST(nowDate) }),
      eventName: 'queue_started',
      requestId,
    });
    return { entry };
  },

  async skipEntry({ auth, bookingId, expectedVersion, reason, requestId }) {
    const entry = await runOfficerQueueTransition({
      auth,
      bookingId,
      expectedVersion,
      allowedStates: [QUEUE_STATES.WAITING, QUEUE_STATES.CALLED],
      nextState: QUEUE_STATES.SKIPPED,
      actionLabel: 'Queue entry skipped',
      buildUpdates: (_nowDate, nowFull) => ({
        skippedAt: nowFull,
        skipReason: reason,
      }),
      reasonOrRef: reason,
      eventName: 'queue_skipped',
      requestId,
    });
    return { entry };
  },

  async completeProcurement({
    auth,
    bookingId,
    expectedVersion,
    commodity,
    quantityQtl,
    qualityGrade,
    moisturePct,
    notes,
    requestId,
  }) {
    const ctx = { tenantId: auth.tenantId };

    return runInTransaction(async (tx) => {
      const existing = await bookingRepository.findById(ctx, bookingId, tx);
      if (!existing) {
        throw AppError.notFound('Queue entry not found.');
      }
      if (existing.centreId !== auth.assignedCentreId) {
        throw AppError.forbidden('Queue entry outside assigned centre scope.');
      }

      const nowDate = new Date();
      const nowFull = formatNowIST(nowDate);
      const existingProcCount = await procurementRepository.countProcurements(ctx, tx);
      const year = existing.dateKey.slice(0, 4);
      const recordNumber = `PRC-${year}-${String(8842 + existingProcCount)}`;
      const procurementId = generateId('prc');
      const paymentId = generateId('pay');

      const completedEntry = await bookingRepository.transitionWithVersion(
        ctx,
        {
          bookingId,
          expectedVersion,
          allowedStates: [QUEUE_STATES.IN_PROGRESS],
          updates: {
            state: QUEUE_STATES.COMPLETED,
            completedAt: nowFull,
            updatedAt: nowFull,
            updatedAtIso: nowDate,
            procurementId,
            paymentId,
          },
        },
        tx
      );

      if (!completedEntry) {
        throw AppError.conflict(
          'Only an In Progress entry at the current version can be completed.',
          'CONFLICT'
        );
      }

      const procurement = await procurementRepository.createProcurement(
        ctx,
        {
          id: procurementId,
          tenantId: ctx.tenantId,
          recordNumber,
          bookingId: existing.id,
          token: existing.token,
          farmerId: existing.farmerId,
          farmerName: existing.farmerName,
          centreId: existing.centreId,
          centreName: existing.centreName,
          dateKey: existing.dateKey,
          dateLabel: existing.dateLabel,
          commodity,
          quantityQtl,
          qualityGrade,
          ...(moisturePct !== undefined ? { moisturePct } : {}),
          officerId: auth.userId,
          officerName: `Officer ${auth.user.name}`,
          completedAt: nowFull,
          ...(notes ? { notes } : {}),
          createdAtIso: nowDate,
        },
        tx
      );

      const payment = await procurementRepository.createPayment(
        ctx,
        {
          id: paymentId,
          tenantId: ctx.tenantId,
          procurementId,
          recordNumber,
          token: existing.token,
          bookingId: existing.id,
          farmerId: existing.farmerId,
          farmerName: existing.farmerName,
          centreId: existing.centreId,
          centreName: existing.centreName,
          dateKey: existing.dateKey,
          dateLabel: existing.dateLabel,
          commodity,
          quantityQtl,
          qualityGrade,
          completedBy: formatShortOfficerName(auth.user.name),
          status: PAYMENT_STATUS.PENDING,
          createdAt: nowFull,
          updatedAt: nowFull,
          createdAtIso: nowDate,
          updatedAtIso: nowDate,
          version: 1,
        },
        tx
      );

      await auditRepository.append(
        ctx,
        buildAuditEvent({
          tenantId: ctx.tenantId,
          actorId: auth.userId,
          actorName: auth.user.name,
          actorRole: auth.role,
          centreId: existing.centreId,
          action: 'Procurement completed & Pending payment created',
          category: AUDIT_CATEGORIES.PROCUREMENT,
          targetId: `${recordNumber} (${existing.token})`,
          previousState: QUEUE_STATES.IN_PROGRESS,
          newState: QUEUE_STATES.COMPLETED,
          reasonOrRef: `${quantityQtl} qtl ${commodity}`,
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      await outboxRepository.enqueue(
        ctx,
        {
          eventId: `prc-complete:${procurement.id}`,
          type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
          payload: {
            event: 'procurement_completed',
            procurementId: procurement.id,
            centreId: existing.centreId,
            occurredAt: nowDate.toISOString(),
          },
        },
        tx
      );

      await outboxRepository.enqueue(
        ctx,
        {
          eventId: `reconcile:${existing.id}`,
          type: OUTBOX_JOB_TYPES.RECONCILIATION_CHECK,
          payload: { bookingId: existing.id },
        },
        tx
      );

      return {
        entry: toPublicBooking(completedEntry),
        procurement: toPublicProcurement(procurement),
        payment: toPublicPayment(payment),
      };
    });
  },

  async listProcurements({ auth }) {
    const ctx = { tenantId: auth.tenantId };
    let filter = {};
    if (auth.role === ROLES.FARMER) {
      filter = { farmerId: auth.userId };
    } else if (auth.role === ROLES.OFFICER) {
      filter = { centreId: auth.assignedCentreId };
    }
    const items = await procurementRepository.findProcurementsScoped(ctx, filter);
    return items.map(toPublicProcurement);
  },
};

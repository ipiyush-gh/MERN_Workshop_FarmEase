import {
  AUDIT_CATEGORIES,
  OUTBOX_JOB_TYPES,
  QUEUE_STATES,
  SLOT_STATUS,
} from '../constants/enums.js';
import { toPublicBooking } from '../models/Booking.js';
import { toPublicPayment } from '../models/Payment.js';
import { toPublicProcurement } from '../models/Procurement.js';
import { toPublicSlot } from '../models/Slot.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { bookingRepository } from '../repositories/bookingRepository.js';
import { centreRepository } from '../repositories/centreRepository.js';
import { outboxRepository } from '../repositories/outboxRepository.js';
import { procurementRepository } from '../repositories/procurementRepository.js';
import { runInTransaction } from '../repositories/txManager.js';
import { AppError } from '../utils/AppError.js';
import { generateId, generateRandomToken } from '../utils/crypto.js';
import { formatNowIST, getDateKeyIST, getMinutesOfDayIST } from '../utils/istTime.js';
import { buildAuditEvent } from './auditHelper.js';

function buildUniqueToken(centreCode, dateKey, seqBase) {
  const ddmm = dateKey.slice(8, 10) + dateKey.slice(5, 7);
  const seq = String(seqBase).padStart(3, '0');
  const suffix = generateRandomToken(2).toUpperCase();
  return `${centreCode}-${ddmm}-${seq}-${suffix}`;
}

export const bookingService = {
  async listMyBookings({ auth, filter = 'all' }) {
    const ctx = { tenantId: auth.tenantId };
    const [allBookings, procurements, payments] = await Promise.all([
      bookingRepository.findByFarmer(ctx, auth.userId),
      procurementRepository.findProcurementsScoped(ctx, { farmerId: auth.userId }),
      procurementRepository.findPaymentsByFarmer(ctx, auth.userId),
    ]);

    const filteredBookings = allBookings.filter((b) => {
      if (filter === 'active') {
        return (
          b.state === QUEUE_STATES.WAITING ||
          b.state === QUEUE_STATES.CALLED ||
          b.state === QUEUE_STATES.IN_PROGRESS
        );
      }
      if (filter === 'completed') return b.state === QUEUE_STATES.COMPLETED;
      if (filter === 'archive') {
        return b.state === QUEUE_STATES.SUPERSEDED || b.state === QUEUE_STATES.SKIPPED;
      }
      return true;
    });

    return {
      bookings: filteredBookings.map(toPublicBooking),
      procurements: procurements.map(toPublicProcurement),
      payments: payments.map(toPublicPayment),
    };
  },

  async getMyBookingById({ auth, bookingId }) {
    const ctx = { tenantId: auth.tenantId };
    const booking = await bookingRepository.findByIdForFarmer(ctx, bookingId, auth.userId);
    if (!booking) {
      throw AppError.notFound('Booking record not found.');
    }

    let procurement = null;
    let payment = null;
    if (booking.procurementId) {
      procurement = await procurementRepository.findProcurementById(ctx, booking.procurementId);
    }
    if (booking.paymentId) {
      payment = await procurementRepository.findPaymentById(ctx, booking.paymentId);
    }

    return {
      booking: toPublicBooking(booking),
      procurement: toPublicProcurement(procurement),
      payment: toPublicPayment(payment),
    };
  },

  async bookSlot({ auth, centreId, slotId, idempotencyKey, requestId }) {
    const ctx = { tenantId: auth.tenantId };
    const centre = await centreRepository.findCentreById(ctx, centreId);
    if (!centre || !centre.active) {
      throw AppError.notFound('Selected procurement centre is unavailable.');
    }

    const todayKey = getDateKeyIST();

    return runInTransaction(async (tx) => {
      if (idempotencyKey) {
        const existingByKey = await bookingRepository.findByIdempotencyKey(
          ctx,
          auth.userId,
          idempotencyKey,
          tx
        );
        if (existingByKey) {
          const existingSlot = await centreRepository.findSlotById(ctx, existingByKey.slotId, tx);
          return {
            replayed: true,
            booking: toPublicBooking(existingByKey),
            slot: toPublicSlot(existingSlot),
          };
        }
      }

      const slot = await centreRepository.findSlotById(ctx, slotId, tx);
      if (!slot || slot.centreId !== centre.id) {
        throw AppError.notFound('Selected procurement slot is unavailable.');
      }

      if (slot.dateKey < todayKey) {
        throw AppError.conflict(
          'Cannot book a slot in the past. Please choose today or an upcoming date.',
          'CAPACITY_EXHAUSTED'
        );
      }

      // PRD A2: One active booking per farmer per centre/date
      const duplicate = await bookingRepository.findActiveForFarmerCentreDate(
        ctx,
        auth.userId,
        centre.id,
        slot.dateKey,
        tx
      );
      if (duplicate) {
        throw AppError.conflict(
          `You already have an active booking (${duplicate.token}) at ${centre.name} on ${slot.dateLabel}. Use "Postpone visit" to change your time slot.`,
          'DUPLICATE_ACTIVE_BOOKING'
        );
      }

      const reservedSlot = await centreRepository.reserveSlotCapacity(ctx, slot.id, centre.id, tx);
      if (!reservedSlot) {
        throw AppError.conflict(
          'This time slot has reached capacity or is closed. Please pick another open window.',
          'CAPACITY_EXHAUSTED'
        );
      }

      const countForDate = await bookingRepository.countForCentreDate(ctx, centre.id, slot.dateKey, tx);
      const token = buildUniqueToken(centre.code, slot.dateKey, countForDate + 1);
      const nowLabel = formatNowIST();
      const nowDate = new Date();

      const newBooking = await bookingRepository.createBooking(
        ctx,
        {
          id: generateId('bkg'),
          tenantId: ctx.tenantId,
          token,
          farmerId: auth.userId,
          farmerName: auth.user.name,
          centreId: centre.id,
          centreName: centre.name,
          slotId: slot.id,
          dateKey: slot.dateKey,
          dateLabel: slot.dateLabel,
          slotWindow: slot.windowLabel,
          gate: centre.gateLabel,
          state: QUEUE_STATES.WAITING,
          version: 1,
          createdAt: nowLabel,
          updatedAt: nowLabel,
          createdAtIso: nowDate,
          updatedAtIso: nowDate,
          ...(idempotencyKey ? { idempotencyKey } : {}),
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
          centreId: centre.id,
          action: 'Slot booking committed',
          category: AUDIT_CATEGORIES.BOOKING,
          targetId: token,
          newState: QUEUE_STATES.WAITING,
          reasonOrRef: `${slot.dateLabel} · ${slot.windowLabel}`,
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      await outboxRepository.enqueue(
        ctx,
        {
          eventId: `bkg-commit:${newBooking.id}`,
          type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
          payload: {
            event: 'booking_committed',
            bookingId: newBooking.id,
            centreId: centre.id,
            slotId: slot.id,
            dateKey: slot.dateKey,
            occurredAt: nowDate.toISOString(),
          },
        },
        tx
      );

      return {
        replayed: false,
        booking: toPublicBooking(newBooking),
        slot: toPublicSlot(reservedSlot),
      };
    });
  },

  async postponeBooking({ auth, bookingId, targetSlotId, expectedVersion, idempotencyKey, requestId }) {
    const ctx = { tenantId: auth.tenantId };
    const todayKey = getDateKeyIST();
    const nowMinutes = getMinutesOfDayIST();

    return runInTransaction(async (tx) => {
      if (idempotencyKey) {
        const existingReplay = await bookingRepository.findByIdempotencyKey(
          ctx,
          auth.userId,
          idempotencyKey,
          tx
        );
        if (existingReplay) {
          return {
            replayed: true,
            replacementBooking: toPublicBooking(existingReplay),
            supersededBooking: null,
          };
        }
      }

      const source = await bookingRepository.findById(ctx, bookingId, tx);
      if (!source || source.farmerId !== auth.userId) {
        throw AppError.notFound('Booking record not found.');
      }

      if (source.state !== QUEUE_STATES.WAITING) {
        throw AppError.conflict(
          `Cannot postpone token ${source.token} because its current status is ${source.state}.`,
          'CONFLICT'
        );
      }

      if (expectedVersion !== undefined && source.version !== expectedVersion) {
        throw AppError.conflict(
          'Booking state changed concurrently. Please refresh before postponing.',
          'CONFLICT'
        );
      }

      if (source.slotId === targetSlotId) {
        throw AppError.badRequest('Please choose a different time slot or date.');
      }

      const centre = await centreRepository.findCentreById(ctx, source.centreId);
      const sourceSlot = await centreRepository.findSlotById(ctx, source.slotId, tx);
      const targetSlot = await centreRepository.findSlotById(ctx, targetSlotId, tx);

      if (!centre || !centre.active || !targetSlot || targetSlot.centreId !== source.centreId) {
        throw AppError.notFound('Destination slot is unavailable.');
      }

      if (centre.postponeCutoffMinutes > 0 && source.dateKey === todayKey && sourceSlot) {
        if (nowMinutes >= sourceSlot.startTimeMinutes - centre.postponeCutoffMinutes) {
          throw AppError.conflict(
            'Postponement cutoff has passed for this slot. Contact the centre desk for assistance.',
            'CONFLICT'
          );
        }
      }

      if (targetSlot.dateKey < todayKey || targetSlot.status !== SLOT_STATUS.OPEN) {
        throw AppError.conflict(
          'Destination slot is closed or in the past. Your original reservation remains valid.',
          'CAPACITY_EXHAUSTED'
        );
      }

      // Check PRD A2 conflict if moving to a different date
      if (targetSlot.dateKey !== source.dateKey) {
        const conflictOnTargetDate = await bookingRepository.findActiveForFarmerCentreDate(
          ctx,
          auth.userId,
          source.centreId,
          targetSlot.dateKey,
          tx
        );
        if (conflictOnTargetDate && conflictOnTargetDate.id !== source.id) {
          throw AppError.conflict(
            `You already have an active token (${conflictOnTargetDate.token}) on ${targetSlot.dateLabel}.`,
            'DUPLICATE_ACTIVE_BOOKING'
          );
        }
      }

      // Reserve target capacity atomically BEFORE superseding source
      const reservedTarget = await centreRepository.reserveSlotCapacity(
        ctx,
        targetSlot.id,
        source.centreId,
        tx
      );
      if (!reservedTarget) {
        throw AppError.conflict(
          'Destination slot is full. Your original reservation remains valid.',
          'CAPACITY_EXHAUSTED'
        );
      }

      await centreRepository.releaseSlotCapacity(ctx, source.slotId, tx);

      const countForDate = await bookingRepository.countForCentreDate(
        ctx,
        source.centreId,
        targetSlot.dateKey,
        tx
      );
      const newToken = buildUniqueToken(centre.code, targetSlot.dateKey, countForDate + 1);
      const nowLabel = formatNowIST();
      const nowDate = new Date();

      const supersededBooking = await bookingRepository.transitionWithVersion(
        ctx,
        {
          bookingId: source.id,
          expectedVersion: source.version,
          allowedStates: [QUEUE_STATES.WAITING],
          updates: {
            state: QUEUE_STATES.SUPERSEDED,
            updatedAt: nowLabel,
            updatedAtIso: nowDate,
            supersededByToken: newToken,
          },
        },
        tx
      );

      if (!supersededBooking) {
        throw AppError.conflict(
          'Booking was updated by an officer before postponement completed. Refresh and try again.',
          'CONFLICT'
        );
      }

      const replacementBooking = await bookingRepository.createBooking(
        ctx,
        {
          id: generateId('bkg'),
          tenantId: ctx.tenantId,
          token: newToken,
          farmerId: auth.userId,
          farmerName: auth.user.name,
          centreId: source.centreId,
          centreName: source.centreName,
          slotId: targetSlot.id,
          dateKey: targetSlot.dateKey,
          dateLabel: targetSlot.dateLabel,
          slotWindow: targetSlot.windowLabel,
          gate: source.gate,
          state: QUEUE_STATES.WAITING,
          version: 1,
          createdAt: nowLabel,
          updatedAt: nowLabel,
          createdAtIso: nowDate,
          updatedAtIso: nowDate,
          supersedesToken: source.token,
          ...(idempotencyKey ? { idempotencyKey } : {}),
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
          centreId: source.centreId,
          action: 'Booking postponed',
          category: AUDIT_CATEGORIES.BOOKING,
          targetId: `${source.token} -> ${newToken}`,
          previousState: QUEUE_STATES.WAITING,
          newState: QUEUE_STATES.SUPERSEDED,
          reasonOrRef: `Moved to ${targetSlot.dateLabel}, ${targetSlot.windowLabel}`,
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      await outboxRepository.enqueue(
        ctx,
        {
          eventId: `bkg-postpone:${source.id}:${replacementBooking.id}`,
          type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
          payload: {
            event: 'booking_postponed',
            oldBookingId: source.id,
            newBookingId: replacementBooking.id,
            centreId: source.centreId,
            occurredAt: nowDate.toISOString(),
          },
        },
        tx
      );

      return {
        replayed: false,
        replacementBooking: toPublicBooking(replacementBooking),
        supersededBooking: toPublicBooking(supersededBooking),
      };
    });
  },
};

import { OUTBOX_JOB_TYPES, ROLES, SLOT_STATUS } from '../constants/enums.js';
import { toPublicCentre } from '../models/Centre.js';
import { toPublicSlot } from '../models/Slot.js';
import { centreRepository } from '../repositories/centreRepository.js';
import { outboxRepository } from '../repositories/outboxRepository.js';
import { AppError } from '../utils/AppError.js';
import { generateId } from '../utils/crypto.js';
import { getDateKeyIST } from '../utils/istTime.js';

export const centreService = {
  async listCentres({ auth }) {
    const ctx = { tenantId: auth.tenantId };
    const centres = await centreRepository.findActiveCentres(ctx);

    if (auth.role === ROLES.OFFICER) {
      return centres.filter((c) => c.id === auth.assignedCentreId).map(toPublicCentre);
    }

    return centres.map(toPublicCentre);
  },

  async listSlotsForCentre({ auth, centreId, dateKey }) {
    if (auth.role === ROLES.OFFICER && centreId !== auth.assignedCentreId) {
      throw AppError.forbidden('Officers can only access their assigned centre.');
    }

    const ctx = { tenantId: auth.tenantId };
    const centre = await centreRepository.findCentreById(ctx, centreId);
    if (!centre || !centre.active) {
      throw AppError.notFound('Procurement centre not found or inactive.');
    }

    const todayKey = getDateKeyIST();
    const rawSlots = await centreRepository.findSlotsByCentre(ctx, centre.id, dateKey);

    // Server time governs slot eligibility (FR-BKG-02): past-date slots are marked closed if queried directly
    const slots = rawSlots
      .filter((s) => (dateKey ? s.dateKey === dateKey : s.dateKey >= todayKey))
      .map((s) => {
        const effectiveStatus = s.dateKey < todayKey ? SLOT_STATUS.CLOSED : s.status;
        return toPublicSlot({ ...s, status: effectiveStatus });
      });

    await outboxRepository.enqueue(ctx, {
      eventId: generateId('evt-slots'),
      type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
      payload: {
        event: 'slots_viewed',
        centreId: centre.id,
        dateKey: dateKey || 'upcoming',
        count: slots.length,
        occurredAt: new Date().toISOString(),
      },
    });

    return {
      centre: toPublicCentre(centre),
      slots,
    };
  },

  async upsertSlot(input) {
    const ctx = { tenantId: input.tenantId };
    const centre = await centreRepository.findCentreById(ctx, input.centreId);
    if (!centre || !centre.active) {
      throw AppError.notFound('Active centre not found in specified tenant.');
    }

    const existing = await centreRepository.findSlotById(ctx, input.id);
    const bookedCount = existing ? existing.bookedCount : 0;

    // PRD FR-BKG-07: Capacity cannot fall below committed visits
    if (input.capacity < bookedCount) {
      throw AppError.conflict(
        `Slot capacity (${input.capacity}) cannot be lower than committed bookings (${bookedCount}).`,
        'CAPACITY_BELOW_COMMITTED'
      );
    }

    // Prevent overlapping windows on the same centre, date, and weighbridge (FR-BKG-07)
    const daySlots = await centreRepository.findSlotsByCentre(ctx, input.centreId, input.dateKey);
    const overlapping = daySlots.find(
      (s) =>
        s.id !== input.id &&
        s.weighbridge === input.weighbridge &&
        input.startTimeMinutes < s.endTimeMinutes &&
        input.endTimeMinutes > s.startTimeMinutes
    );
    if (overlapping) {
      throw AppError.conflict(
        `Slot overlaps with existing slot ${overlapping.id} on ${input.weighbridge}.`,
        'OVERLAPPING_SLOT'
      );
    }

    const effectiveStatus =
      input.status === SLOT_STATUS.CLOSED
        ? SLOT_STATUS.CLOSED
        : bookedCount >= input.capacity
          ? SLOT_STATUS.FULL
          : SLOT_STATUS.OPEN;

    const saved = await centreRepository.upsertSlot(ctx, {
      ...input,
      bookedCount,
      status: effectiveStatus,
    });

    return toPublicSlot(saved);
  },
};

import { env } from '../config/env.js';
import { SLOT_STATUS } from '../constants/enums.js';
import { CentreModel } from '../models/Centre.js';
import { SlotModel } from '../models/Slot.js';
import { memoryDb } from './memoryStore.js';
import { assertTenantContext } from './tenantGuard.js';
import { sessionOpts } from './txManager.js';

function isMemory() {
  return env.dbDriver === 'memory';
}

export const centreRepository = {
  /**
   * Public-safe eligible centre discovery across active organizations.
   * Used only for farmer centre discovery when tenant is resolved from centreId.
   */
  async findPublicActiveCentres(tenantIdFilter) {
    if (isMemory()) {
      return memoryDb.collections.centres.filter(
        (c) => c.active && (!tenantIdFilter || c.tenantId === tenantIdFilter)
      );
    }
    const query = { active: true };
    if (tenantIdFilter) query.tenantId = tenantIdFilter;
    return CentreModel.find(query).sort({ id: 1 }).lean();
  },

  async findPublicCentreById(centreId) {
    if (isMemory()) {
      return memoryDb.collections.centres.find((c) => c.id === centreId && c.active) || null;
    }
    return CentreModel.findOne({ id: centreId, active: true }).lean();
  },

  async findActiveCentres(ctx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.centres.filter((c) => c.tenantId === tenantId && c.active);
    }
    return CentreModel.find({ tenantId, active: true }).sort({ id: 1 }).lean();
  },

  async findCentreById(ctx, centreId) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.centres.find((c) => c.tenantId === tenantId && c.id === centreId) || null
      );
    }
    return CentreModel.findOne({ tenantId, id: centreId }).lean();
  },

  async upsertCentre(ctx, centreData, tx) {
    const tenantId = assertTenantContext(ctx);
    const payload = { ...centreData, tenantId };
    if (isMemory()) {
      const idx = memoryDb.collections.centres.findIndex(
        (c) => c.tenantId === tenantId && c.id === payload.id
      );
      if (idx >= 0) memoryDb.collections.centres[idx] = { ...payload };
      else memoryDb.collections.centres.push({ ...payload });
      return payload;
    }
    return CentreModel.findOneAndUpdate(
      { tenantId, id: payload.id },
      { $set: payload },
      { upsert: true, new: true, ...sessionOpts(tx) }
    ).lean();
  },

  async findSlotsByCentre(ctx, centreId, dateKey) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.slots
        .filter(
          (s) =>
            s.tenantId === tenantId &&
            s.centreId === centreId &&
            (!dateKey || s.dateKey === dateKey)
        )
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.startTimeMinutes - b.startTimeMinutes);
    }
    const query = { tenantId, centreId };
    if (dateKey) query.dateKey = dateKey;
    return SlotModel.find(query).sort({ dateKey: 1, startTimeMinutes: 1 }).lean();
  },

  async findSlotById(ctx, slotId, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.slots.find((s) => s.tenantId === tenantId && s.id === slotId) || null
      );
    }
    return SlotModel.findOne({ tenantId, id: slotId }, null, sessionOpts(tx)).lean();
  },

  async upsertSlot(ctx, slotData, tx) {
    const tenantId = assertTenantContext(ctx);
    const payload = { ...slotData, tenantId };
    if (isMemory()) {
      const idx = memoryDb.collections.slots.findIndex(
        (s) => s.tenantId === tenantId && s.id === payload.id
      );
      if (idx >= 0) memoryDb.collections.slots[idx] = { ...payload };
      else memoryDb.collections.slots.push({ ...payload });
      return payload;
    }
    return SlotModel.findOneAndUpdate(
      { tenantId, id: payload.id },
      { $set: payload },
      { upsert: true, new: true, ...sessionOpts(tx) }
    ).lean();
  },

  /**
   * Atomically reserves 1 capacity unit if slot is open and bookedCount < capacity.
   */
  async reserveSlotCapacity(ctx, slotId, centreId, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      const slot = memoryDb.collections.slots.find(
        (s) =>
          s.tenantId === tenantId &&
          s.id === slotId &&
          s.centreId === centreId &&
          s.status === SLOT_STATUS.OPEN &&
          s.bookedCount < s.capacity
      );
      if (!slot) return null;
      slot.bookedCount += 1;
      slot.status = slot.bookedCount >= slot.capacity ? SLOT_STATUS.FULL : SLOT_STATUS.OPEN;
      return { ...slot };
    }

    const updated = await SlotModel.findOneAndUpdate(
      {
        tenantId,
        id: slotId,
        centreId,
        status: SLOT_STATUS.OPEN,
        $expr: { $lt: ['$bookedCount', '$capacity'] },
      },
      [
        {
          $set: {
            bookedCount: { $add: ['$bookedCount', 1] },
            status: {
              $cond: [
                { $gte: [{ $add: ['$bookedCount', 1] }, '$capacity'] },
                SLOT_STATUS.FULL,
                SLOT_STATUS.OPEN,
              ],
            },
          },
        },
      ],
      { new: true, ...sessionOpts(tx) }
    ).lean();

    return updated;
  },

  /**
   * Atomically releases 1 capacity unit (used during booking postponement).
   */
  async releaseSlotCapacity(ctx, slotId, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      const slot = memoryDb.collections.slots.find(
        (s) => s.tenantId === tenantId && s.id === slotId && s.bookedCount > 0
      );
      if (!slot) return null;
      slot.bookedCount -= 1;
      if (slot.status !== SLOT_STATUS.CLOSED) {
        slot.status = slot.bookedCount >= slot.capacity ? SLOT_STATUS.FULL : SLOT_STATUS.OPEN;
      }
      return { ...slot };
    }

    return SlotModel.findOneAndUpdate(
      { tenantId, id: slotId, bookedCount: { $gt: 0 } },
      [
        {
          $set: {
            bookedCount: { $subtract: ['$bookedCount', 1] },
            status: {
              $cond: [
                { $eq: ['$status', SLOT_STATUS.CLOSED] },
                SLOT_STATUS.CLOSED,
                {
                  $cond: [
                    { $lt: [{ $subtract: ['$bookedCount', 1] }, '$capacity'] },
                    SLOT_STATUS.OPEN,
                    SLOT_STATUS.FULL,
                  ],
                },
              ],
            },
          },
        },
      ],
      { new: true, ...sessionOpts(tx) }
    ).lean();
  },
};

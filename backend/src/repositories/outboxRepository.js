import { env } from '../config/env.js';
import { OutboxJobModel } from '../models/OutboxJob.js';
import { generateId } from '../utils/crypto.js';
import { memoryDb } from './memoryStore.js';
import { assertTenantContext } from './tenantGuard.js';
import { sessionOpts } from './txManager.js';

function isMemory() {
  return env.dbDriver === 'memory';
}

export const outboxRepository = {
  async enqueue(ctx, { eventId, type, payload, maxAttempts = 5 }, tx) {
    const tenantId = assertTenantContext(ctx);
    const job = {
      id: generateId('job'),
      eventId,
      tenantId,
      type,
      payload,
      status: 'pending',
      attempts: 0,
      maxAttempts,
      nextRunAt: new Date(),
      lockedUntil: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    if (isMemory()) {
      if (memoryDb.collections.outbox_jobs.some((j) => j.eventId === eventId)) {
        return null;
      }
      memoryDb.collections.outbox_jobs.push(job);
      return { ...job };
    }

    try {
      const [created] = await OutboxJobModel.create([job], sessionOpts(tx));
      return created.toObject();
    } catch (err) {
      if (err?.code === 11000) return null;
      throw err;
    }
  },

  async claimNextPending(leaseMs = 30000) {
    const now = new Date();
    const lockedUntil = new Date(now.getTime() + leaseMs);

    if (isMemory()) {
      const job = memoryDb.collections.outbox_jobs.find(
        (j) =>
          (j.status === 'pending' && new Date(j.nextRunAt) <= now) ||
          (j.status === 'processing' && j.lockedUntil && new Date(j.lockedUntil) <= now)
      );
      if (!job) return null;
      job.status = 'processing';
      job.attempts += 1;
      job.lockedUntil = lockedUntil;
      job.updatedAt = now;
      return { ...job };
    }

    return OutboxJobModel.findOneAndUpdate(
      {
        $or: [
          { status: 'pending', nextRunAt: { $lte: now } },
          { status: 'processing', lockedUntil: { $lte: now } },
        ],
      },
      {
        $set: { status: 'processing', lockedUntil },
        $inc: { attempts: 1 },
      },
      { sort: { nextRunAt: 1, createdAt: 1 }, new: true }
    ).lean();
  },

  async markCompleted(jobId, scrubbedPayload) {
    const updates = {
      status: 'completed',
      lockedUntil: null,
      ...(scrubbedPayload ? { payload: scrubbedPayload } : {}),
    };
    if (isMemory()) {
      const j = memoryDb.collections.outbox_jobs.find((item) => item.id === jobId);
      if (j) Object.assign(j, updates, { updatedAt: new Date() });
      return;
    }
    await OutboxJobModel.updateOne({ id: jobId }, { $set: updates });
  },

  async markFailedOrQuarantine(job, errorMessage) {
    const isQuarantined = job.attempts >= job.maxAttempts;
    const backoffMs = Math.min(60000, 1000 * 2 ** Math.max(0, job.attempts - 1));
    const updates = {
      status: isQuarantined ? 'quarantined' : 'pending',
      lockedUntil: null,
      lastError: String(errorMessage || 'Unknown worker error').slice(0, 500),
      nextRunAt: new Date(Date.now() + backoffMs),
    };

    if (isMemory()) {
      const j = memoryDb.collections.outbox_jobs.find((item) => item.id === job.id);
      if (j) Object.assign(j, updates, { updatedAt: new Date() });
      return updates.status;
    }

    await OutboxJobModel.updateOne({ id: job.id }, { $set: updates });
    return updates.status;
  },

  async findQuarantined(ctx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.outbox_jobs.filter(
        (j) => j.tenantId === tenantId && j.status === 'quarantined'
      );
    }
    return OutboxJobModel.find({ tenantId, status: 'quarantined' }).lean();
  },
};

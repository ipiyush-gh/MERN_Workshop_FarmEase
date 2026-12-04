import { env } from '../config/env.js';
import { AuditEventModel } from '../models/AuditEvent.js';
import { memoryDb } from './memoryStore.js';
import { assertTenantContext } from './tenantGuard.js';
import { sessionOpts } from './txManager.js';

function isMemory() {
  return env.dbDriver === 'memory';
}

export const auditRepository = {
  async append(ctx, eventData, tx) {
    const tenantId = assertTenantContext(ctx);
    const payload = {
      ...eventData,
      tenantId,
      timestampIso: eventData.timestampIso || new Date(),
    };
    if (isMemory()) {
      memoryDb.collections.audit_events.unshift(payload);
      return { ...payload };
    }
    const [created] = await AuditEventModel.create([payload], sessionOpts(tx));
    return created.toObject();
  },

  async findByTenant(ctx, { category, page = 1, limit = 50 } = {}) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      const filtered = memoryDb.collections.audit_events
        .filter((e) => {
          if (e.tenantId !== tenantId) return false;
          if (category && category !== 'ALL' && e.category !== category) return false;
          return true;
        })
        .sort((a, b) => new Date(b.timestampIso) - new Date(a.timestampIso));

      const total = filtered.length;
      const start = (page - 1) * limit;
      return { items: filtered.slice(start, start + limit), total };
    }

    const query = { tenantId };
    if (category && category !== 'ALL') query.category = category;

    const [items, total] = await Promise.all([
      AuditEventModel.find(query)
        .sort({ timestampIso: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditEventModel.countDocuments(query),
    ]);

    return { items, total };
  },
};

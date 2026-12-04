import { env } from '../config/env.js';
import { PAYMENT_STATUS } from '../constants/enums.js';
import { ProcurementModel } from '../models/Procurement.js';
import { PaymentModel } from '../models/Payment.js';
import { memoryDb } from './memoryStore.js';
import { assertTenantContext } from './tenantGuard.js';
import { sessionOpts } from './txManager.js';

function isMemory() {
  return env.dbDriver === 'memory';
}

export const procurementRepository = {
  async countProcurements(ctx, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.procurements.filter((p) => p.tenantId === tenantId).length;
    }
    return ProcurementModel.countDocuments({ tenantId }, sessionOpts(tx));
  },

  async createProcurement(ctx, data, tx) {
    const tenantId = assertTenantContext(ctx);
    const payload = { ...data, tenantId };
    if (isMemory()) {
      memoryDb.collections.procurements.unshift(payload);
      return { ...payload };
    }
    const [created] = await ProcurementModel.create([payload], sessionOpts(tx));
    return created.toObject();
  },

  async createPayment(ctx, data, tx) {
    const tenantId = assertTenantContext(ctx);
    const payload = { ...data, tenantId };
    if (isMemory()) {
      memoryDb.collections.payments.unshift(payload);
      return { ...payload };
    }
    const [created] = await PaymentModel.create([payload], sessionOpts(tx));
    return created.toObject();
  },

  async findProcurementById(ctx, id) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.procurements.find((p) => p.tenantId === tenantId && p.id === id) ||
        null
      );
    }
    return ProcurementModel.findOne({ tenantId, id }).lean();
  },

  async findProcurementsScoped(ctx, { farmerId, centreId } = {}) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.procurements
        .filter((p) => {
          if (p.tenantId !== tenantId) return false;
          if (farmerId && p.farmerId !== farmerId) return false;
          if (centreId && p.centreId !== centreId) return false;
          return true;
        })
        .sort((a, b) => b.recordNumber.localeCompare(a.recordNumber));
    }
    const query = { tenantId };
    if (farmerId) query.farmerId = farmerId;
    if (centreId) query.centreId = centreId;
    return ProcurementModel.find(query).sort({ recordNumber: -1 }).lean();
  },

  async findPaymentsByFarmer(ctx, farmerId) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.payments.filter(
        (p) => p.tenantId === tenantId && p.farmerId === farmerId
      );
    }
    return PaymentModel.find({ tenantId, farmerId }).sort({ recordNumber: -1 }).lean();
  },

  async findPaymentById(ctx, paymentId, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.payments.find(
          (p) => p.tenantId === tenantId && p.id === paymentId
        ) || null
      );
    }
    return PaymentModel.findOne({ tenantId, id: paymentId }, null, sessionOpts(tx)).lean();
  },

  async findPaymentsForAdmin(ctx, { centreId, status, date, page = 1, limit = 50, todayDateKey }) {
    const tenantId = assertTenantContext(ctx);
    const normalizedDate = date?.trim().toLowerCase();

    if (isMemory()) {
      const tenantAll = memoryDb.collections.payments.filter((p) => p.tenantId === tenantId);
      const filtered = tenantAll
        .filter((p) => {
          if (centreId && centreId !== 'ALL' && p.centreId !== centreId) return false;
          if (status && status !== 'ALL' && p.status !== status) return false;
          if (
            normalizedDate &&
            normalizedDate !== 'all' &&
            !p.dateLabel.toLowerCase().includes(normalizedDate) &&
            p.dateKey !== normalizedDate
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => b.recordNumber.localeCompare(a.recordNumber));

      const total = filtered.length;
      const start = (page - 1) * limit;
      const items = filtered.slice(start, start + limit);

      const pendingCount = tenantAll.filter((p) => p.status === PAYMENT_STATUS.PENDING).length;
      const verifiedPaidTodayCount = tenantAll.filter(
        (p) => p.dateKey === todayDateKey && p.status === PAYMENT_STATUS.PAID
      ).length;
      const recordedVolumeToday = Number(
        tenantAll
          .filter((p) => p.dateKey === todayDateKey)
          .reduce((sum, p) => sum + p.quantityQtl, 0)
          .toFixed(1)
      );

      return {
        items,
        total,
        summary: { pendingCount, verifiedPaidTodayCount, recordedVolumeToday },
      };
    }

    const query = { tenantId };
    if (centreId && centreId !== 'ALL') query.centreId = centreId;
    if (status && status !== 'ALL') query.status = status;
    if (normalizedDate && normalizedDate !== 'all') {
      const escaped = normalizedDate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { dateLabel: { $regex: escaped, $options: 'i' } },
        { dateKey: normalizedDate },
      ];
    }

    const [items, total, tenantAllSummary] = await Promise.all([
      PaymentModel.find(query)
        .sort({ recordNumber: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      PaymentModel.countDocuments(query),
      PaymentModel.aggregate([
        { $match: { tenantId } },
        {
          $group: {
            _id: null,
            pendingCount: {
              $sum: { $cond: [{ $eq: ['$status', PAYMENT_STATUS.PENDING] }, 1, 0] },
            },
            verifiedPaidTodayCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$dateKey', todayDateKey] },
                      { $eq: ['$status', PAYMENT_STATUS.PAID] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            recordedVolumeToday: {
              $sum: { $cond: [{ $eq: ['$dateKey', todayDateKey] }, '$quantityQtl', 0] },
            },
          },
        },
      ]),
    ]);

    const agg = tenantAllSummary[0] || {
      pendingCount: 0,
      verifiedPaidTodayCount: 0,
      recordedVolumeToday: 0,
    };

    return {
      items,
      total,
      summary: {
        pendingCount: agg.pendingCount,
        verifiedPaidTodayCount: agg.verifiedPaidTodayCount,
        recordedVolumeToday: Number(agg.recordedVolumeToday.toFixed(1)),
      },
    };
  },

  async verifyPaymentWithVersion(ctx, { paymentId, expectedVersion, updates }, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      const idx = memoryDb.collections.payments.findIndex(
        (p) =>
          p.tenantId === tenantId &&
          p.id === paymentId &&
          p.version === expectedVersion &&
          p.status === PAYMENT_STATUS.PENDING
      );
      if (idx < 0) return null;
      const updated = {
        ...memoryDb.collections.payments[idx],
        ...updates,
        version: expectedVersion + 1,
      };
      memoryDb.collections.payments[idx] = updated;
      return { ...updated };
    }

    return PaymentModel.findOneAndUpdate(
      {
        tenantId,
        id: paymentId,
        version: expectedVersion,
        status: PAYMENT_STATUS.PENDING,
      },
      {
        $set: updates,
        $inc: { version: 1 },
      },
      { new: true, ...sessionOpts(tx) }
    ).lean();
  },
};

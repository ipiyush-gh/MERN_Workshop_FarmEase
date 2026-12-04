import mongoose from 'mongoose';
import { OUTBOX_JOB_TYPES } from '../constants/enums.js';

const outboxJobSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    eventId: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true, index: true },
    type: { type: String, enum: Object.values(OUTBOX_JOB_TYPES), required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'quarantined'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    nextRunAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date, default: null },
    lastError: { type: String },
  },
  { timestamps: true, versionKey: false, collection: 'outbox_jobs' }
);

outboxJobSchema.index({ status: 1, nextRunAt: 1 });

export const OutboxJobModel =
  mongoose.models.OutboxJob || mongoose.model('OutboxJob', outboxJobSchema);

import { SLOT_STATUS } from '../constants/enums.js';
import { AppError } from '../utils/AppError.js';

const ID_RE = /^[A-Za-z0-9\-_]{2,80}$/;
const IDEMPOTENCY_RE = /^[A-Za-z0-9\-_]{4,120}$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateCreateBooking(req) {
  const { centreId, slotId, idempotencyKey } = req.body || {};
  const errors = [];

  if (typeof centreId !== 'string' || !ID_RE.test(centreId.trim())) {
    errors.push({ field: 'centreId', message: 'Valid centreId is required.' });
  }
  if (typeof slotId !== 'string' || !ID_RE.test(slotId.trim())) {
    errors.push({ field: 'slotId', message: 'Valid slotId is required.' });
  }
  if (idempotencyKey !== undefined && idempotencyKey !== null && idempotencyKey !== '') {
    if (typeof idempotencyKey !== 'string' || !IDEMPOTENCY_RE.test(idempotencyKey.trim())) {
      errors.push({ field: 'idempotencyKey', message: 'Invalid idempotencyKey format.' });
    }
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);

  return {
    centreId: centreId.trim(),
    slotId: slotId.trim(),
    idempotencyKey: typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : undefined,
  };
}

export function validatePostponeBooking(req) {
  const { bookingId } = req.params || {};
  const { targetSlotId, expectedVersion, idempotencyKey } = req.body || {};
  const errors = [];

  if (typeof bookingId !== 'string' || !ID_RE.test(bookingId.trim())) {
    errors.push({ field: 'bookingId', message: 'Valid bookingId parameter is required.' });
  }
  if (typeof targetSlotId !== 'string' || !ID_RE.test(targetSlotId.trim())) {
    errors.push({ field: 'targetSlotId', message: 'Valid targetSlotId is required.' });
  }
  if (expectedVersion !== undefined) {
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      errors.push({ field: 'expectedVersion', message: 'expectedVersion must be a positive integer.' });
    }
  }
  if (idempotencyKey !== undefined && idempotencyKey !== null && idempotencyKey !== '') {
    if (typeof idempotencyKey !== 'string' || !IDEMPOTENCY_RE.test(idempotencyKey.trim())) {
      errors.push({ field: 'idempotencyKey', message: 'Invalid idempotencyKey format.' });
    }
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);

  return {
    bookingId: bookingId.trim(),
    targetSlotId: targetSlotId.trim(),
    expectedVersion,
    idempotencyKey: typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : undefined,
  };
}

export function validateUpsertSlot(req) {
  const body = req.body || {};
  const errors = [];

  if (typeof body.id !== 'string' || !ID_RE.test(body.id.trim())) {
    errors.push({ field: 'id', message: 'Valid slot id is required.' });
  }
  if (typeof body.tenantId !== 'string' || !ID_RE.test(body.tenantId.trim())) {
    errors.push({ field: 'tenantId', message: 'Valid tenantId is required.' });
  }
  if (typeof body.centreId !== 'string' || !ID_RE.test(body.centreId.trim())) {
    errors.push({ field: 'centreId', message: 'Valid centreId is required.' });
  }
  if (typeof body.dateKey !== 'string' || !DATE_KEY_RE.test(body.dateKey.trim())) {
    errors.push({ field: 'dateKey', message: 'dateKey must be YYYY-MM-DD.' });
  }
  if (!Number.isInteger(body.capacity) || body.capacity < 1 || body.capacity > 5000) {
    errors.push({ field: 'capacity', message: 'capacity must be an integer between 1 and 5000.' });
  }
  if (body.status && !Object.values(SLOT_STATUS).includes(body.status)) {
    errors.push({ field: 'status', message: 'status must be open, full, or closed.' });
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);

  return {
    id: body.id.trim(),
    tenantId: body.tenantId.trim(),
    centreId: body.centreId.trim(),
    dateKey: body.dateKey.trim(),
    dateLabel: String(body.dateLabel || body.dateKey).trim(),
    dateShortLabel: String(body.dateShortLabel || body.dateLabel || body.dateKey).trim(),
    dateShortLabelMr: String(body.dateShortLabelMr || body.dateLabel || body.dateKey).trim(),
    windowLabel: String(body.windowLabel || '09:00 AM – 11:00 AM').trim(),
    startTimeMinutes: Number.isInteger(body.startTimeMinutes) ? body.startTimeMinutes : 540,
    endTimeMinutes: Number.isInteger(body.endTimeMinutes) ? body.endTimeMinutes : 660,
    weighbridge: String(body.weighbridge || 'Weighbridge 1').trim(),
    weighbridgeMr: String(body.weighbridgeMr || body.weighbridge || 'वेब्रिज १').trim(),
    capacity: body.capacity,
    status: body.status || SLOT_STATUS.OPEN,
  };
}

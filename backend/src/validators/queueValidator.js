import { APPROVED_SKIP_REASONS, QUALITY_GRADES } from '../constants/enums.js';
import { AppError } from '../utils/AppError.js';

const ID_RE = /^[A-Za-z0-9\-_]{2,80}$/;

export function validateQueueTransition(req) {
  const { bookingId } = req.params || {};
  const { expectedVersion } = req.body || {};
  const errors = [];

  if (typeof bookingId !== 'string' || !ID_RE.test(bookingId.trim())) {
    errors.push({ field: 'bookingId', message: 'Valid bookingId parameter is required.' });
  }
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    errors.push({ field: 'expectedVersion', message: 'expectedVersion must be a positive integer.' });
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);
  return { bookingId: bookingId.trim(), expectedVersion };
}

export function validateSkipQueue(req) {
  const { bookingId, expectedVersion } = validateQueueTransition(req);
  const { reason } = req.body || {};
  const cleanReason = typeof reason === 'string' ? reason.trim() : '';

  if (!cleanReason || !APPROVED_SKIP_REASONS.includes(cleanReason)) {
    throw AppError.badRequest('Validation failed.', [
      {
        field: 'reason',
        message: `reason must be one of the approved skip reasons: ${APPROVED_SKIP_REASONS.join('; ')}.`,
      },
    ]);
  }

  return { bookingId, expectedVersion, reason: cleanReason };
}

export function validateCompleteProcurement(req) {
  const { bookingId, expectedVersion } = validateQueueTransition(req);
  const { commodity, quantityQtl, qualityGrade, moisturePct, notes } = req.body || {};
  const errors = [];

  const cleanCommodity = typeof commodity === 'string' ? commodity.trim() : '';
  if (cleanCommodity.length < 2 || cleanCommodity.length > 60) {
    errors.push({ field: 'commodity', message: 'Commodity must be 2–60 characters.' });
  }
  if (typeof quantityQtl !== 'number' || !Number.isFinite(quantityQtl) || quantityQtl <= 0 || quantityQtl > 5000) {
    errors.push({
      field: 'quantityQtl',
      message: 'Enter a valid positive net weight in quintals (0.1–5000 qtl).',
    });
  }
  if (!QUALITY_GRADES.includes(qualityGrade)) {
    errors.push({ field: 'qualityGrade', message: 'qualityGrade must be FAQ, Grade A, or Grade B.' });
  }
  if (moisturePct !== undefined && moisturePct !== null) {
    if (typeof moisturePct !== 'number' || !Number.isFinite(moisturePct) || moisturePct < 1 || moisturePct > 40) {
      errors.push({ field: 'moisturePct', message: 'moisturePct must be between 1 and 40.' });
    }
  }
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== 'string' || notes.trim().length > 500) {
      errors.push({ field: 'notes', message: 'notes must be at most 500 characters.' });
    }
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);

  return {
    bookingId,
    expectedVersion,
    commodity: cleanCommodity,
    quantityQtl: Math.round(quantityQtl * 10) / 10,
    qualityGrade,
    moisturePct: moisturePct !== undefined && moisturePct !== null ? Math.round(moisturePct * 10) / 10 : undefined,
    notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
  };
}

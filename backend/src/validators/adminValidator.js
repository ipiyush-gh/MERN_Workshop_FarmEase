import { AUDIT_CATEGORIES, PAYMENT_STATUS } from '../constants/enums.js';
import { AppError } from '../utils/AppError.js';

const ID_RE = /^[A-Za-z0-9\-_]{2,80}$/;
const EVIDENCE_REF_RE = /^[A-Za-z0-9\-_/.]{4,100}$/;

export function validateVerifyPayment(req) {
  const { paymentId } = req.params || {};
  const { expectedVersion, evidenceRef } = req.body || {};
  const errors = [];

  if (typeof paymentId !== 'string' || !ID_RE.test(paymentId.trim())) {
    errors.push({ field: 'paymentId', message: 'Valid paymentId parameter is required.' });
  }
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    errors.push({ field: 'expectedVersion', message: 'expectedVersion must be a positive integer.' });
  }
  const cleanRef = typeof evidenceRef === 'string' ? evidenceRef.trim() : '';
  if (!EVIDENCE_REF_RE.test(cleanRef)) {
    errors.push({
      field: 'evidenceRef',
      message: 'Enter a valid external payment evidence reference (4–100 alphanumeric/-/_/. characters).',
    });
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);
  return { paymentId: paymentId.trim(), expectedVersion, evidenceRef: cleanRef };
}

export function validateAdminPaymentsQuery(req) {
  const { centreId, status, date, page, limit } = req.query || {};
  const parsedPage = page ? Number.parseInt(page, 10) : 1;
  const parsedLimit = limit ? Number.parseInt(limit, 10) : 50;

  if (!Number.isInteger(parsedPage) || parsedPage < 1) {
    throw AppError.badRequest('Invalid page parameter.');
  }
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
    throw AppError.badRequest('Invalid limit parameter (1–100).');
  }
  if (status && status !== 'ALL' && !Object.values(PAYMENT_STATUS).includes(status)) {
    throw AppError.badRequest('Invalid status filter.');
  }

  return {
    centreId: typeof centreId === 'string' && centreId.trim() ? centreId.trim() : 'ALL',
    status: status || 'ALL',
    date: typeof date === 'string' ? date.trim() : '',
    page: parsedPage,
    limit: parsedLimit,
  };
}

export function validateAuditQuery(req) {
  const { category, page, limit } = req.query || {};
  const parsedPage = page ? Number.parseInt(page, 10) : 1;
  const parsedLimit = limit ? Number.parseInt(limit, 10) : 50;

  if (!Number.isInteger(parsedPage) || parsedPage < 1) {
    throw AppError.badRequest('Invalid page parameter.');
  }
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
    throw AppError.badRequest('Invalid limit parameter (1–100).');
  }
  if (category && category !== 'ALL' && !Object.values(AUDIT_CATEGORIES).includes(category)) {
    throw AppError.badRequest('Invalid category filter.');
  }

  return {
    category: category || 'ALL',
    page: parsedPage,
    limit: parsedLimit,
  };
}

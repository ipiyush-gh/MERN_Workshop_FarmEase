export const ROLES = Object.freeze({
  FARMER: 'farmer',
  OFFICER: 'officer',
  ADMIN: 'admin',
});

export const USER_STATUS = Object.freeze({
  UNVERIFIED: 'unverified',
  ACTIVE: 'active',
  DISABLED: 'disabled',
});

export const QUEUE_STATES = Object.freeze({
  WAITING: 'Waiting',
  CALLED: 'Called',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  SKIPPED: 'Skipped',
  SUPERSEDED: 'Superseded',
});

export const ACTIVE_BOOKING_STATES = Object.freeze([
  QUEUE_STATES.WAITING,
  QUEUE_STATES.CALLED,
  QUEUE_STATES.IN_PROGRESS,
]);

export const TERMINAL_BOOKING_STATES = Object.freeze([
  QUEUE_STATES.COMPLETED,
  QUEUE_STATES.SKIPPED,
  QUEUE_STATES.SUPERSEDED,
]);

export const SLOT_STATUS = Object.freeze({
  OPEN: 'open',
  FULL: 'full',
  CLOSED: 'closed',
});

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'Pending',
  PAID: 'Paid',
});

export const QUALITY_GRADES = Object.freeze(['FAQ', 'Grade A', 'Grade B']);

export const APPROVED_SKIP_REASONS = Object.freeze([
  'Farmer absent after call',
  'Produce moisture above threshold',
  'Incomplete weighbridge documents',
  'Farmer requested reschedule',
]);

export const AUDIT_CATEGORIES = Object.freeze({
  AUTH: 'Auth',
  BOOKING: 'Booking',
  QUEUE: 'Queue',
  PROCUREMENT: 'Procurement',
  PAYMENT: 'Payment',
});

export const OUTBOX_JOB_TYPES = Object.freeze({
  SEND_OTP_EMAIL: 'SEND_OTP_EMAIL',
  ANALYTICS_EVENT: 'ANALYTICS_EVENT',
  RECONCILIATION_CHECK: 'RECONCILIATION_CHECK',
});

export const DEFAULT_TENANT_ID = 'nashik-fpo';
export const SESSION_COOKIE_NAME = 'fe_sid';
export const CSRF_COOKIE_NAME = 'fe_csrf';

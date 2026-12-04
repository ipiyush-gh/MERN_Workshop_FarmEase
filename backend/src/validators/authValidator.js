import { ROLES } from '../constants/enums.js';
import { AppError } from '../utils/AppError.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_RE = /^\d{6}$/;

function assertField(errors, condition, field, message) {
  if (!condition) errors.push({ field, message });
}

export function validateRegister(req) {
  const { name, email, phone, village, password } = req.body || {};
  const errors = [];

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const digits = cleanPhone.replace(/\D/g, '');
  const cleanVillage = typeof village === 'string' ? village.trim() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  assertField(errors, cleanName.length >= 2 && cleanName.length <= 100, 'name', 'Full name must be 2–100 characters.');
  assertField(errors, cleanEmail.length <= 254 && EMAIL_RE.test(cleanEmail), 'email', 'Enter a valid email address.');
  assertField(errors, digits.length >= 10 && digits.length <= 15, 'phone', 'Enter a valid 10–15 digit mobile number.');
  assertField(errors, cleanVillage.length <= 120, 'village', 'Village must be at most 120 characters.');
  assertField(
    errors,
    rawPassword.length >= 8 && rawPassword.length <= 128 && /[A-Za-z]/.test(rawPassword) && /\d/.test(rawPassword),
    'password',
    'Password must be 8–128 characters and include at least one letter and one number.'
  );

  if (errors.length) {
    throw AppError.badRequest('Validation failed.', errors);
  }

  return {
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    village: cleanVillage || 'Nashik District',
    password: rawPassword,
  };
}

export function validateVerifyOtp(req) {
  const { email, code } = req.body || {};
  const errors = [];

  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanCode = typeof code === 'string' ? code.trim() : '';

  assertField(errors, EMAIL_RE.test(cleanEmail), 'email', 'Enter a valid email address.');
  assertField(errors, OTP_RE.test(cleanCode), 'code', 'OTP code must be a 6-digit number.');

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);
  return { email: cleanEmail, code: cleanCode };
}

export function validateResendOtp(req) {
  const { email } = req.body || {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(cleanEmail)) {
    throw AppError.badRequest('Validation failed.', [
      { field: 'email', message: 'Enter a valid email address.' },
    ]);
  }
  return { email: cleanEmail };
}

export function validateLogin(req) {
  const { email, password } = req.body || {};
  const errors = [];
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  assertField(errors, EMAIL_RE.test(cleanEmail), 'email', 'Enter a valid email address.');
  assertField(errors, rawPassword.length >= 1 && rawPassword.length <= 128, 'password', 'Password is required.');

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);
  return { email: cleanEmail, password: rawPassword };
}

export function validateProvisionStaff(req) {
  const { name, email, phone, password, role, tenantId, centreId, actorId } = req.body || {};
  const errors = [];

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const rawPassword = typeof password === 'string' ? password : '';
  const cleanTenant = typeof tenantId === 'string' ? tenantId.trim() : '';
  const cleanCentre = typeof centreId === 'string' ? centreId.trim() : '';

  assertField(errors, cleanName.length >= 2 && cleanName.length <= 100, 'name', 'Name must be 2–100 characters.');
  assertField(errors, EMAIL_RE.test(cleanEmail), 'email', 'Valid email is required.');
  assertField(errors, cleanPhone.replace(/\D/g, '').length >= 10, 'phone', 'Valid phone is required.');
  assertField(errors, rawPassword.length >= 8 && rawPassword.length <= 128, 'password', 'Password must be 8–128 characters.');
  assertField(errors, role === ROLES.OFFICER || role === ROLES.ADMIN, 'role', 'Role must be officer or admin.');
  assertField(errors, cleanTenant.length >= 2 && cleanTenant.length <= 80, 'tenantId', 'tenantId is required.');
  if (role === ROLES.OFFICER) {
    assertField(errors, cleanCentre.length >= 2 && cleanCentre.length <= 80, 'centreId', 'centreId is required for officers.');
  }

  if (errors.length) throw AppError.badRequest('Validation failed.', errors);
  return {
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    password: rawPassword,
    role,
    tenantId: cleanTenant,
    centreId: cleanCentre || undefined,
    actorId: typeof actorId === 'string' && actorId.trim() ? actorId.trim() : 'ops-control-plane',
  };
}

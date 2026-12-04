import { env } from '../config/env.js';
import {
  AUDIT_CATEGORIES,
  DEFAULT_TENANT_ID,
  OUTBOX_JOB_TYPES,
  ROLES,
  USER_STATUS,
} from '../constants/enums.js';
import { toPublicUser } from '../models/User.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { centreRepository } from '../repositories/centreRepository.js';
import { outboxRepository } from '../repositories/outboxRepository.js';
import { platformRepository } from '../repositories/platformRepository.js';
import { runInTransaction } from '../repositories/txManager.js';
import { AppError } from '../utils/AppError.js';
import {
  encryptOtpForDelivery,
  generateId,
  generateOtpCode,
  generateRandomToken,
  hashOtpCode,
  hashPassword,
  sha256Hex,
  timingSafeEqualHex,
  verifyPassword,
} from '../utils/crypto.js';
import { buildAuditEvent } from './auditHelper.js';

// Precomputed dummy scrypt hash to equalize timing when account is not found
let dummyHashPromise = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('DummyPassword123!');
  }
  return dummyHashPromise;
}

async function createSessionForUser(user, tenantId, tx) {
  const rawToken = generateRandomToken(32);
  const csrfToken = generateRandomToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.sessionTtlHours * 60 * 60 * 1000);

  const session = await platformRepository.createSession(
    {
      id: generateId('ses'),
      tokenHash: sha256Hex(rawToken),
      csrfToken,
      userId: user.id,
      tenantId,
      role: user.role,
      lastActiveAt: now,
      expiresAt,
      revokedAt: null,
    },
    tx
  );

  return { session, rawToken, csrfToken };
}

export const authService = {
  async registerFarmer({ name, email, phone, village, password, requestId }) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.otpTtlMinutes * 60 * 1000);
    const resendAvailableAt = new Date(now.getTime() + env.otpResendCooldownSeconds * 1000);

    const existing = await platformRepository.findUserByEmail(email);

    // Non-enumerating behavior when email already belongs to a verified/disabled account (FR-AUTH-01)
    if (existing && existing.verified) {
      await auditRepository.append(
        { tenantId: existing.tenantId || DEFAULT_TENANT_ID },
        buildAuditEvent({
          tenantId: existing.tenantId || DEFAULT_TENANT_ID,
          actorId: existing.id,
          actorName: existing.name,
          actorRole: existing.role,
          action: 'Duplicate registration attempt suppressed',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: existing.id,
          requestId,
          outcome: 'Rejected',
        })
      );

      return {
        message: 'If this email is eligible, a verification OTP has been dispatched.',
        challenge: {
          email,
          expiresAt: expiresAt.getTime(),
          resendAvailableAt: resendAvailableAt.getTime(),
          attemptsRemaining: env.otpMaxAttempts,
        },
      };
    }

    const passwordHash = await hashPassword(password);
    const otpCode = generateOtpCode();
    const codeHash = hashOtpCode(email, otpCode);
    const tenantId = DEFAULT_TENANT_ID;

    await runInTransaction(async (tx) => {
      let userId;
      if (existing && !existing.verified) {
        userId = existing.id;
        await platformRepository.updateUserById(
          userId,
          { name, phone, village, passwordHash },
          tx
        );
      } else {
        userId = generateId('farmer');
        await platformRepository.createUser(
          {
            id: userId,
            tenantId,
            name,
            email,
            phone,
            village,
            passwordHash,
            role: ROLES.FARMER,
            verified: false,
            status: USER_STATUS.UNVERIFIED,
            tenantLabel: 'Farmer Portal',
          },
          tx
        );
      }

      await platformRepository.invalidateActiveOtpsForEmail(email, tx);
      await platformRepository.createOtpChallenge(
        {
          id: generateId('otp'),
          email,
          userId,
          codeHash,
          expiresAt,
          resendAvailableAt,
          attemptsRemaining: env.otpMaxAttempts,
          status: 'active',
        },
        tx
      );

      await outboxRepository.enqueue(
        { tenantId },
        {
          eventId: generateId('evt-otp'),
          type: OUTBOX_JOB_TYPES.SEND_OTP_EMAIL,
          payload: {
            to: email,
            encryptedCode: encryptOtpForDelivery(otpCode, email),
            expiresAt: expiresAt.toISOString(),
            ttlMinutes: env.otpTtlMinutes,
          },
        },
        tx
      );

      await auditRepository.append(
        { tenantId },
        buildAuditEvent({
          tenantId,
          actorId: userId,
          actorName: name,
          actorRole: ROLES.FARMER,
          action: 'Farmer registration initiated (OTP queued)',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: userId,
          newState: 'Unverified',
          requestId,
          outcome: 'Success',
        }),
        tx
      );
    });

    return {
      message: 'If this email is eligible, a verification OTP has been dispatched.',
      challenge: {
        email,
        expiresAt: expiresAt.getTime(),
        resendAvailableAt: resendAvailableAt.getTime(),
        attemptsRemaining: env.otpMaxAttempts,
      },
    };
  },

  async resendFarmerOtp({ email, requestId }) {
    const existing = await platformRepository.findUserByEmail(email);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.otpTtlMinutes * 60 * 1000);
    const resendAvailableAt = new Date(now.getTime() + env.otpResendCooldownSeconds * 1000);

    if (!existing || existing.verified) {
      return {
        message: 'If an unverified registration exists, a new OTP has been dispatched.',
        challenge: {
          email,
          expiresAt: expiresAt.getTime(),
          resendAvailableAt: resendAvailableAt.getTime(),
          attemptsRemaining: env.otpMaxAttempts,
        },
      };
    }

    const latest = await platformRepository.findLatestActiveOtpByEmail(email);
    if (latest && now.getTime() < new Date(latest.resendAvailableAt).getTime()) {
      const waitSec = Math.ceil((new Date(latest.resendAvailableAt).getTime() - now.getTime()) / 1000);
      throw AppError.tooManyRequests(
        `Please wait ${waitSec}s before requesting a new verification code.`,
        'RESEND_COOLDOWN'
      );
    }

    const otpCode = generateOtpCode();
    const codeHash = hashOtpCode(email, otpCode);
    const tenantId = existing.tenantId || DEFAULT_TENANT_ID;

    await runInTransaction(async (tx) => {
      await platformRepository.invalidateActiveOtpsForEmail(email, tx);
      await platformRepository.createOtpChallenge(
        {
          id: generateId('otp'),
          email,
          userId: existing.id,
          codeHash,
          expiresAt,
          resendAvailableAt,
          attemptsRemaining: env.otpMaxAttempts,
          status: 'active',
        },
        tx
      );
      await outboxRepository.enqueue(
        { tenantId },
        {
          eventId: generateId('evt-otp'),
          type: OUTBOX_JOB_TYPES.SEND_OTP_EMAIL,
          payload: {
            to: email,
            encryptedCode: encryptOtpForDelivery(otpCode, email),
            expiresAt: expiresAt.toISOString(),
            ttlMinutes: env.otpTtlMinutes,
          },
        },
        tx
      );
      await auditRepository.append(
        { tenantId },
        buildAuditEvent({
          tenantId,
          actorId: existing.id,
          actorName: existing.name,
          actorRole: ROLES.FARMER,
          action: 'Farmer OTP resent',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: existing.id,
          requestId,
          outcome: 'Success',
        }),
        tx
      );
    });

    return {
      message: 'Verification OTP resent.',
      challenge: {
        email,
        expiresAt: expiresAt.getTime(),
        resendAvailableAt: resendAvailableAt.getTime(),
        attemptsRemaining: env.otpMaxAttempts,
      },
    };
  },

  async verifyFarmerOtp({ email, code, requestId }) {
    const challenge = await platformRepository.findLatestActiveOtpByEmail(email);
    if (!challenge) {
      throw AppError.badRequest('No active verification challenge for this email.', [], 'INVALID_OTP');
    }

    if (Date.now() > new Date(challenge.expiresAt).getTime()) {
      await platformRepository.markOtpStatus(challenge.id, 'expired');
      throw AppError.gone('OTP expired. Please request a new verification code.', 'OTP_EXPIRED');
    }

    if (challenge.attemptsRemaining <= 0) {
      throw AppError.tooManyRequests(
        'Maximum verification attempts exceeded. Request a new verification code.',
        'OTP_ATTEMPTS_EXCEEDED'
      );
    }

    const expectedHash = hashOtpCode(email, code);
    if (!timingSafeEqualHex(expectedHash, challenge.codeHash)) {
      const updated = await platformRepository.decrementOtpAttempts(challenge.id);
      const remaining = updated?.attemptsRemaining ?? 0;
      if (remaining <= 0) {
        await platformRepository.markOtpStatus(challenge.id, 'invalidated');
        throw AppError.tooManyRequests(
          'Maximum verification attempts exceeded. Request a new verification code.',
          'OTP_ATTEMPTS_EXCEEDED'
        );
      }
      throw AppError.unauthorized(
        `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        'INVALID_OTP'
      );
    }

    return runInTransaction(async (tx) => {
      const consumed = await platformRepository.markOtpStatus(challenge.id, 'consumed', tx);
      if (!consumed) {
        throw AppError.badRequest('No active verification challenge for this email.', [], 'INVALID_OTP');
      }
      const user = await platformRepository.updateUserById(
        challenge.userId,
        { verified: true, status: USER_STATUS.ACTIVE },
        tx
      );
      if (!user) {
        throw AppError.notFound('Account not found.');
      }

      const tenantId = user.tenantId || DEFAULT_TENANT_ID;
      await platformRepository.upsertMembership(
        {
          id: generateId('mem'),
          userId: user.id,
          tenantId,
          role: ROLES.FARMER,
          status: 'active',
          provisionedBy: 'self-otp-verification',
        },
        tx
      );
      const { rawToken, csrfToken } = await createSessionForUser(user, tenantId, tx);

      await auditRepository.append(
        { tenantId },
        buildAuditEvent({
          tenantId,
          actorId: user.id,
          actorName: user.name,
          actorRole: ROLES.FARMER,
          action: 'Farmer OTP verified & registered',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: user.id,
          previousState: 'Unverified',
          newState: 'Verified Farmer',
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      await outboxRepository.enqueue(
        { tenantId },
        {
          eventId: generateId('evt-signup'),
          type: OUTBOX_JOB_TYPES.ANALYTICS_EVENT,
          payload: {
            event: 'signup_verified',
            userRef: sha256Hex(user.id).slice(0, 16),
            occurredAt: new Date().toISOString(),
          },
        },
        tx
      );

      return {
        user: toPublicUser(user),
        rawSessionToken: rawToken,
        csrfToken,
      };
    });
  },

  async login({ email, password, requestId }) {
    const user = await platformRepository.findUserByEmail(email, { includePasswordHash: true });
    const hashToCheck = user?.passwordHash || (await getDummyHash());
    const passwordMatches = await verifyPassword(password, hashToCheck);

    if (!user || !passwordMatches || !user.verified || user.status !== USER_STATUS.ACTIVE) {
      const tenantId = user?.tenantId || DEFAULT_TENANT_ID;
      await auditRepository.append(
        { tenantId },
        buildAuditEvent({
          tenantId,
          actorId: user?.id || 'anonymous',
          actorName: user?.name || 'Unauthenticated',
          actorRole: user?.role || 'system',
          action: 'Sign in rejected',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: user?.id || 'unknown',
          reasonOrRef: !user || !passwordMatches ? 'Invalid credentials' : 'Account unverified or disabled',
          requestId,
          outcome: 'Rejected',
        })
      );

      throw AppError.unauthorized('Invalid credentials or email verification pending.');
    }

    const tenantId = user.tenantId || DEFAULT_TENANT_ID;
    if (user.role === ROLES.OFFICER || user.role === ROLES.ADMIN) {
      const membership = await platformRepository.findActiveMembership(user.id, tenantId);
      if (!membership || membership.role !== user.role) {
        throw AppError.forbidden('Staff membership is inactive or revoked.');
      }
      if (user.role === ROLES.OFFICER) {
        const assignments = await platformRepository.findActiveStaffAssignments(user.id, tenantId);
        if (!assignments.length) {
          throw AppError.forbidden('Officer centre assignment is inactive or revoked.');
        }
      }
    }

    return runInTransaction(async (tx) => {
      const { rawToken, csrfToken } = await createSessionForUser(user, tenantId, tx);

      await auditRepository.append(
        { tenantId },
        buildAuditEvent({
          tenantId,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          centreId: user.assignedCentreId,
          action: 'Session authenticated',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: user.id,
          newState: 'Active session',
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      return {
        user: toPublicUser(user),
        rawSessionToken: rawToken,
        csrfToken,
      };
    });
  },

  async logout({ auth, requestId }) {
    await runInTransaction(async (tx) => {
      await platformRepository.revokeSessionById(auth.sessionId, tx);
      await auditRepository.append(
        { tenantId: auth.tenantId },
        buildAuditEvent({
          tenantId: auth.tenantId,
          actorId: auth.userId,
          actorName: auth.user.name,
          actorRole: auth.role,
          centreId: auth.assignedCentreId,
          action: 'Session signed out',
          category: AUDIT_CATEGORIES.AUTH,
          targetId: auth.userId,
          previousState: 'Active session',
          newState: 'Signed out',
          requestId,
          outcome: 'Success',
        }),
        tx
      );
    });
  },

  async provisionStaff({ name, email, phone, password, role, tenantId, centreId, village, actorId, requestId }) {
    const org = await platformRepository.findOrganizationById(tenantId);
    if (!org || org.status !== 'active') {
      throw AppError.notFound(`Active organization '${tenantId}' not found.`);
    }

    let centre = null;
    if (role === ROLES.OFFICER) {
      centre = await centreRepository.findCentreById({ tenantId }, centreId);
      if (!centre || !centre.active) {
        throw AppError.notFound(`Active centre '${centreId}' not found in tenant '${tenantId}'.`);
      }
    }

    const existing = await platformRepository.findUserByEmail(email);
    if (existing) {
      throw AppError.conflict('A user with this email already exists.', 'DUPLICATE_EMAIL');
    }

    const passwordHash = await hashPassword(password);
    const userId = generateId(role);
    const tenantLabel =
      role === ROLES.FARMER
        ? `${org.name} Farmer`
        : role === ROLES.OFFICER
          ? `Officer • ${centre.name.replace(' Centre', '').replace(' Main', ' Main')}`
          : `Tenant Admin • ${org.name}`;

    const createdUser = await runInTransaction(async (tx) => {
      const user = await platformRepository.createUser(
        {
          id: userId,
          tenantId,
          name,
          email,
          phone,
          ...(role === ROLES.FARMER ? { village: village || 'Nashik District' } : {}),
          passwordHash,
          role,
          verified: true,
          status: USER_STATUS.ACTIVE,
          ...(centre ? { assignedCentreId: centre.id, assignedCentreLabel: tenantLabel } : {}),
          tenantLabel,
        },
        tx
      );

      await platformRepository.upsertMembership(
        {
          id: generateId('mem'),
          userId: user.id,
          tenantId,
          role,
          status: 'active',
          provisionedBy: actorId,
        },
        tx
      );

      if (role === ROLES.OFFICER && centre) {
        await platformRepository.upsertStaffAssignment(
          {
            id: generateId('asg'),
            userId: user.id,
            tenantId,
            centreId: centre.id,
            role: ROLES.OFFICER,
            status: 'active',
            assignedBy: actorId,
          },
          tx
        );
      }

      await auditRepository.append(
        { tenantId },
        buildAuditEvent({
          tenantId,
          actorId,
          actorName: actorId,
          actorRole: 'system',
          centreId: centre?.id,
          action: `Account provisioned (${role})`,
          category: AUDIT_CATEGORIES.AUTH,
          targetId: user.id,
          newState: `Active ${role}`,
          reasonOrRef: centre ? `Assigned centre ${centre.id}` : `Tenant scope ${tenantId}`,
          requestId,
          outcome: 'Success',
        }),
        tx
      );

      return user;
    });

    return toPublicUser(createdUser);
  },
};

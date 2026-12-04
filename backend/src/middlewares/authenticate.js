import { env } from '../config/env.js';
import { ROLES, SESSION_COOKIE_NAME, USER_STATUS } from '../constants/enums.js';
import { toPublicUser } from '../models/User.js';
import { platformRepository } from '../repositories/platformRepository.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sha256Hex } from '../utils/crypto.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string') {
    throw AppError.unauthorized('Authentication required.');
  }

  const tokenHash = sha256Hex(rawToken);
  const session = await platformRepository.findActiveSessionByTokenHash(tokenHash);
  if (!session) {
    throw AppError.unauthorized('Session is invalid or expired.');
  }

  const idleLimitMs = env.sessionIdleMinutes * 60 * 1000;
  const lastActiveMs = new Date(session.lastActiveAt).getTime();
  if (Date.now() - lastActiveMs > idleLimitMs) {
    await platformRepository.revokeSessionById(session.id);
    throw AppError.unauthorized('Session timed out due to inactivity. Please sign in again.');
  }

  const user = await platformRepository.findUserById(session.userId);
  if (!user || !user.verified || user.status !== USER_STATUS.ACTIVE) {
    await platformRepository.revokeSessionById(session.id);
    throw AppError.unauthorized('Account is unverified or disabled.');
  }

  let assignedCentreId = user.assignedCentreId;
  if (user.role === ROLES.OFFICER || user.role === ROLES.ADMIN) {
    const membership = await platformRepository.findActiveMembership(user.id, session.tenantId);
    if (!membership || membership.role !== user.role) {
      await platformRepository.revokeSessionById(session.id);
      throw AppError.forbidden('Tenant staff membership is inactive or revoked.');
    }

    if (user.role === ROLES.OFFICER) {
      const assignments = await platformRepository.findActiveStaffAssignments(
        user.id,
        session.tenantId
      );
      if (!assignments.length) {
        await platformRepository.revokeSessionById(session.id);
        throw AppError.forbidden('Officer centre assignment is missing or revoked.');
      }
      assignedCentreId = assignments[0].centreId;
    }
  }

  await platformRepository.touchSession(session.id, new Date());

  req.auth = {
    sessionId: session.id,
    csrfToken: session.csrfToken,
    userId: user.id,
    role: user.role,
    tenantId: session.tenantId,
    assignedCentreId,
    user: toPublicUser(user),
  };

  next();
});

import { env } from '../config/env.js';
import { OrganizationModel } from '../models/Organization.js';
import { UserModel } from '../models/User.js';
import { MembershipModel } from '../models/Membership.js';
import { StaffAssignmentModel } from '../models/StaffAssignment.js';
import { SessionModel } from '../models/Session.js';
import { OtpChallengeModel } from '../models/OtpChallenge.js';
import { memoryDb } from './memoryStore.js';
import { sessionOpts } from './txManager.js';

function isMemory() {
  return env.dbDriver === 'memory';
}

export const platformRepository = {
  async upsertOrganization(orgData, tx) {
    if (isMemory()) {
      const idx = memoryDb.collections.organizations.findIndex((o) => o.id === orgData.id);
      const record = { ...orgData, updatedAt: new Date(), createdAt: orgData.createdAt || new Date() };
      if (idx >= 0) memoryDb.collections.organizations[idx] = record;
      else memoryDb.collections.organizations.push(record);
      return record;
    }
    return OrganizationModel.findOneAndUpdate(
      { id: orgData.id },
      { $set: orgData },
      { upsert: true, new: true, ...sessionOpts(tx) }
    );
  },

  async findOrganizationById(id) {
    if (isMemory()) {
      return memoryDb.collections.organizations.find((o) => o.id === id) || null;
    }
    return OrganizationModel.findOne({ id }).lean();
  },

  async findUserById(id, { includePasswordHash = false } = {}) {
    if (isMemory()) {
      const user = memoryDb.collections.users.find((u) => u.id === id);
      if (!user) return null;
      if (includePasswordHash) return { ...user };
      const { passwordHash: _ignored, ...rest } = user;
      return rest;
    }
    const query = UserModel.findOne({ id });
    if (includePasswordHash) query.select('+passwordHash');
    return query.lean();
  },

  async findUserByEmail(email, { includePasswordHash = false } = {}) {
    const normalized = email.trim().toLowerCase();
    if (isMemory()) {
      const user = memoryDb.collections.users.find((u) => u.email.toLowerCase() === normalized);
      if (!user) return null;
      if (includePasswordHash) return { ...user };
      const { passwordHash: _ignored, ...rest } = user;
      return rest;
    }
    const query = UserModel.findOne({ email: normalized });
    if (includePasswordHash) query.select('+passwordHash');
    return query.lean();
  },

  async createUser(userData, tx) {
    if (isMemory()) {
      const normalized = userData.email.trim().toLowerCase();
      if (memoryDb.collections.users.some((u) => u.email.toLowerCase() === normalized)) {
        const err = new Error('Duplicate email');
        err.code = 11000;
        throw err;
      }
      const record = { ...userData, email: normalized, createdAt: new Date(), updatedAt: new Date() };
      memoryDb.collections.users.push(record);
      return record;
    }
    const [created] = await UserModel.create([userData], sessionOpts(tx));
    return created.toObject();
  },

  async updateUserById(id, updates, tx) {
    if (isMemory()) {
      const idx = memoryDb.collections.users.findIndex((u) => u.id === id);
      if (idx < 0) return null;
      memoryDb.collections.users[idx] = {
        ...memoryDb.collections.users[idx],
        ...updates,
        updatedAt: new Date(),
      };
      return { ...memoryDb.collections.users[idx] };
    }
    return UserModel.findOneAndUpdate({ id }, { $set: updates }, { new: true, ...sessionOpts(tx) }).lean();
  },

  async upsertMembership(membershipData, tx) {
    if (isMemory()) {
      const idx = memoryDb.collections.memberships.findIndex(
        (m) => m.userId === membershipData.userId && m.tenantId === membershipData.tenantId
      );
      const record = { ...membershipData, updatedAt: new Date(), createdAt: new Date() };
      if (idx >= 0) memoryDb.collections.memberships[idx] = record;
      else memoryDb.collections.memberships.push(record);
      return record;
    }
    return MembershipModel.findOneAndUpdate(
      { userId: membershipData.userId, tenantId: membershipData.tenantId },
      { $set: membershipData },
      { upsert: true, new: true, ...sessionOpts(tx) }
    ).lean();
  },

  async findActiveMembership(userId, tenantId) {
    if (isMemory()) {
      return (
        memoryDb.collections.memberships.find(
          (m) => m.userId === userId && m.tenantId === tenantId && m.status === 'active'
        ) || null
      );
    }
    return MembershipModel.findOne({ userId, tenantId, status: 'active' }).lean();
  },

  async upsertStaffAssignment(assignmentData, tx) {
    if (isMemory()) {
      const idx = memoryDb.collections.staff_assignments.findIndex(
        (a) =>
          a.userId === assignmentData.userId &&
          a.tenantId === assignmentData.tenantId &&
          a.centreId === assignmentData.centreId
      );
      const record = { ...assignmentData, updatedAt: new Date(), createdAt: new Date() };
      if (idx >= 0) memoryDb.collections.staff_assignments[idx] = record;
      else memoryDb.collections.staff_assignments.push(record);
      return record;
    }
    return StaffAssignmentModel.findOneAndUpdate(
      {
        userId: assignmentData.userId,
        tenantId: assignmentData.tenantId,
        centreId: assignmentData.centreId,
      },
      { $set: assignmentData },
      { upsert: true, new: true, ...sessionOpts(tx) }
    ).lean();
  },

  async findActiveStaffAssignments(userId, tenantId) {
    if (isMemory()) {
      return memoryDb.collections.staff_assignments.filter(
        (a) => a.userId === userId && a.tenantId === tenantId && a.status === 'active'
      );
    }
    return StaffAssignmentModel.find({ userId, tenantId, status: 'active' }).lean();
  },

  async createSession(sessionData, tx) {
    if (isMemory()) {
      const record = { ...sessionData, createdAt: new Date(), updatedAt: new Date() };
      memoryDb.collections.sessions.push(record);
      return record;
    }
    const [created] = await SessionModel.create([sessionData], sessionOpts(tx));
    return created.toObject();
  },

  async findActiveSessionByTokenHash(tokenHash) {
    if (isMemory()) {
      const now = Date.now();
      return (
        memoryDb.collections.sessions.find(
          (s) => s.tokenHash === tokenHash && !s.revokedAt && new Date(s.expiresAt).getTime() > now
        ) || null
      );
    }
    return SessionModel.findOne({
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).lean();
  },

  async touchSession(id, lastActiveAt) {
    if (isMemory()) {
      const s = memoryDb.collections.sessions.find((item) => item.id === id);
      if (s) s.lastActiveAt = lastActiveAt;
      return;
    }
    await SessionModel.updateOne({ id }, { $set: { lastActiveAt } });
  },

  async revokeSessionById(id, tx) {
    const now = new Date();
    if (isMemory()) {
      const s = memoryDb.collections.sessions.find((item) => item.id === id);
      if (s) s.revokedAt = now;
      return;
    }
    await SessionModel.updateOne({ id }, { $set: { revokedAt: now } }, sessionOpts(tx));
  },

  async revokeAllUserSessions(userId, tx) {
    const now = new Date();
    if (isMemory()) {
      for (const s of memoryDb.collections.sessions) {
        if (s.userId === userId && !s.revokedAt) s.revokedAt = now;
      }
      return;
    }
    await SessionModel.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now } },
      sessionOpts(tx)
    );
  },

  async invalidateActiveOtpsForEmail(email, tx) {
    const normalized = email.trim().toLowerCase();
    if (isMemory()) {
      for (const c of memoryDb.collections.otp_challenges) {
        if (c.email === normalized && c.status === 'active') {
          c.status = 'invalidated';
        }
      }
      return;
    }
    await OtpChallengeModel.updateMany(
      { email: normalized, status: 'active' },
      { $set: { status: 'invalidated' } },
      sessionOpts(tx)
    );
  },

  async createOtpChallenge(challengeData, tx) {
    if (isMemory()) {
      const record = { ...challengeData, createdAt: new Date(), updatedAt: new Date() };
      memoryDb.collections.otp_challenges.push(record);
      return record;
    }
    const [created] = await OtpChallengeModel.create([challengeData], sessionOpts(tx));
    return created.toObject();
  },

  async findLatestActiveOtpByEmail(email) {
    const normalized = email.trim().toLowerCase();
    if (isMemory()) {
      const matches = memoryDb.collections.otp_challenges.filter(
        (c) => c.email === normalized && c.status === 'active'
      );
      return matches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null;
    }
    return OtpChallengeModel.findOne({ email: normalized, status: 'active' })
      .sort({ createdAt: -1 })
      .lean();
  },

  async decrementOtpAttempts(id, tx) {
    if (isMemory()) {
      const c = memoryDb.collections.otp_challenges.find((item) => item.id === id);
      if (!c || c.status !== 'active' || c.attemptsRemaining <= 0) return null;
      c.attemptsRemaining = Math.max(0, c.attemptsRemaining - 1);
      return { ...c };
    }
    return OtpChallengeModel.findOneAndUpdate(
      { id, status: 'active', attemptsRemaining: { $gt: 0 } },
      { $inc: { attemptsRemaining: -1 } },
      { new: true, ...sessionOpts(tx) }
    ).lean();
  },

  async markOtpStatus(id, status, tx) {
    if (isMemory()) {
      const c = memoryDb.collections.otp_challenges.find((item) => item.id === id);
      if (!c || c.status !== 'active') return null;
      if (status === 'consumed' && (c.attemptsRemaining <= 0 || c.expiresAt <= new Date())) return null;
      c.status = status;
      return c;
    }
    const filter = { id, status: 'active' };
    if (status === 'consumed') {
      filter.attemptsRemaining = { $gt: 0 };
      filter.expiresAt = { $gt: new Date() };
    }
    return OtpChallengeModel.findOneAndUpdate(
      filter,
      { $set: { status } },
      { new: true, ...sessionOpts(tx) }
    ).lean();
  },
};

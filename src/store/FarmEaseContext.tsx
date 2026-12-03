import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  SEED_CENTRES,
  SEED_SLOTS,
  SEED_USERS,
  TENANT_ID,
  buildSeedState,
} from '../data/seedData';
import {
  AuditEvent,
  BookingQueueEntry,
  Language,
  OtpChallenge,
  PaymentRecord,
  ProcurementCentre,
  ProcurementRecord,
  SlotInventory,
  UserAccount,
} from '../types/famease';

const STORAGE_KEY = 'farmease_app_state_v1';

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  code?: 'CONFLICT' | 'VALIDATION' | 'DUPLICATE' | 'CAPACITY' | 'FORBIDDEN' | 'NOT_FOUND';
  data?: T;
}

interface PersistedState {
  users: UserAccount[];
  currentUserId: string | null;
  language: Language;
  centres: ProcurementCentre[];
  slots: SlotInventory[];
  bookings: BookingQueueEntry[];
  procurements: ProcurementRecord[];
  payments: PaymentRecord[];
  auditLog: AuditEvent[];
  lastRefreshedAt: string;
}

interface FarmEaseContextValue {
  users: UserAccount[];
  currentUser: UserAccount | null;
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  centres: ProcurementCentre[];
  slots: SlotInventory[];
  bookings: BookingQueueEntry[];
  procurements: ProcurementRecord[];
  payments: PaymentRecord[];
  auditLog: AuditEvent[];
  lastRefreshedAt: string;
  otpChallenge: OtpChallenge | null;
  toastMessage: { id: number; text: string; tone: 'success' | 'error' | 'info' } | null;
  clearToast: () => void;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;

  // Auth actions
  signInAsUser: (userId: string) => ActionResult<UserAccount>;
  signInWithCredentials: (email: string) => ActionResult<UserAccount>;
  signOut: () => void;
  startFarmerRegistration: (input: {
    name: string;
    email: string;
    phone: string;
    village: string;
  }) => ActionResult<OtpChallenge>;
  verifyFarmerOtp: (code: string) => ActionResult<UserAccount>;
  resendFarmerOtp: () => ActionResult<OtpChallenge>;
  cancelOtpChallenge: () => void;

  // Farmer actions
  bookSlot: (input: {
    centreId: string;
    slotId: string;
    idempotencyKey?: string;
  }) => ActionResult<BookingQueueEntry>;
  postponeBooking: (input: {
    bookingId: string;
    targetSlotId: string;
  }) => ActionResult<BookingQueueEntry>;

  // Officer actions
  callQueueEntry: (bookingId: string, expectedVersion: number) => ActionResult<BookingQueueEntry>;
  startProcurement: (bookingId: string, expectedVersion: number) => ActionResult<BookingQueueEntry>;
  skipQueueEntry: (
    bookingId: string,
    expectedVersion: number,
    reason: string
  ) => ActionResult<BookingQueueEntry>;
  completeProcurement: (input: {
    bookingId: string;
    expectedVersion: number;
    commodity: string;
    quantityQtl: number;
    qualityGrade: 'FAQ' | 'Grade A' | 'Grade B';
    moisturePct?: number;
    notes?: string;
  }) => ActionResult<{ procurement: ProcurementRecord; payment: PaymentRecord }>;

  // Admin actions
  markPaymentPaid: (input: {
    paymentId: string;
    expectedVersion: number;
    evidenceRef: string;
  }) => ActionResult<PaymentRecord>;

  // System actions
  refreshData: () => string;
  resetDemoData: () => void;
}

const FarmEaseContext = createContext<FarmEaseContextValue | null>(null);

function formatNowIST(): string {
  try {
    const now = new Date();
    const datePart = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(now);
    const timePart = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(now);
    return `${datePart}, ${timePart} IST`;
  } catch {
    return '03 Dec 2026, 10:15 AM IST';
  }
}

function formatTimeOnlyIST(): string {
  try {
    const timePart = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
    return `${timePart} IST`;
  } catch {
    return '10:15 AM IST';
  }
}

function makeReqId(): string {
  return `req-${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialState(): PersistedState {
  const seed = buildSeedState();
  return {
    users: SEED_USERS,
    currentUserId: 'farmer-asha',
    language: 'en',
    centres: SEED_CENTRES,
    slots: SEED_SLOTS,
    bookings: seed.bookings,
    procurements: seed.procurements,
    payments: seed.payments,
    auditLog: seed.auditLog,
    lastRefreshedAt: '03 Dec 2026, 10:14 AM IST',
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as PersistedState;
    if (!parsed || !Array.isArray(parsed.centres) || !Array.isArray(parsed.bookings)) {
      return createInitialState();
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function FarmEaseProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [otpChallenge, setOtpChallenge] = useState<OtpChallenge | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    id: number;
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in sandbox
    }
  }, [state]);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ id: Date.now(), text, tone });
  }, []);

  const clearToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  );

  const setLanguage = useCallback((lang: Language) => {
    setState((prev) => ({ ...prev, language: lang }));
  }, []);

  const toggleLanguage = useCallback(() => {
    setState((prev) => ({ ...prev, language: prev.language === 'en' ? 'mr' : 'en' }));
  }, []);

  const signInAsUser = useCallback(
    (userId: string): ActionResult<UserAccount> => {
      const target = state.users.find((u) => u.id === userId && u.verified);
      if (!target) {
        return { ok: false, error: 'Account not found or not verified.', code: 'FORBIDDEN' };
      }
      const event: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: target.id,
        actorName: target.name,
        actorRole: target.role,
        centreId: target.assignedCentreId,
        action: 'Session authenticated',
        category: 'Auth',
        targetId: target.id,
        newState: 'Active session',
        timestamp: formatNowIST(),
        requestId: makeReqId(),
        outcome: 'Success',
      };
      setState((prev) => ({
        ...prev,
        currentUserId: target.id,
        auditLog: [event, ...prev.auditLog],
      }));
      setOtpChallenge(null);
      notify(`Signed in as ${target.name} (${target.tenantLabel})`, 'success');
      return { ok: true, data: target };
    },
    [state.users, notify]
  );

  const signInWithCredentials = useCallback(
    (email: string): ActionResult<UserAccount> => {
      const normalized = email.trim().toLowerCase();
      if (!normalized) {
        return { ok: false, error: 'Enter your registered email address.', code: 'VALIDATION' };
      }
      const matched = state.users.find((u) => u.email.toLowerCase() === normalized);
      if (!matched || !matched.verified) {
        return {
          ok: false,
          error: 'Invalid credentials or email verification pending.',
          code: 'FORBIDDEN',
        };
      }
      return signInAsUser(matched.id);
    },
    [state.users, signInAsUser]
  );

  const signOut = useCallback(() => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      const event: AuditEvent | null = actor
        ? {
            id: `aud-${Date.now()}`,
            tenantId: TENANT_ID,
            actorId: actor.id,
            actorName: actor.name,
            actorRole: actor.role,
            centreId: actor.assignedCentreId,
            action: 'Session signed out',
            category: 'Auth',
            targetId: actor.id,
            previousState: 'Active session',
            newState: 'Signed out',
            timestamp: formatNowIST(),
            requestId: makeReqId(),
            outcome: 'Success',
          }
        : null;
      return {
        ...prev,
        currentUserId: null,
        auditLog: event ? [event, ...prev.auditLog] : prev.auditLog,
      };
    });
  }, []);

  const startFarmerRegistration = useCallback(
    (input: {
      name: string;
      email: string;
      phone: string;
      village: string;
    }): ActionResult<OtpChallenge> => {
      const name = input.name.trim();
      const email = input.email.trim().toLowerCase();
      const phone = input.phone.trim();
      const village = input.village.trim();

      if (!name || name.length < 2) {
        return { ok: false, error: 'Please enter your full name.', code: 'VALIDATION' };
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, error: 'Please enter a valid email address.', code: 'VALIDATION' };
      }
      if (!phone || phone.replace(/\D/g, '').length < 10) {
        return { ok: false, error: 'Please enter a valid 10-digit mobile number.', code: 'VALIDATION' };
      }
      if (state.users.some((u) => u.email.toLowerCase() === email && u.verified)) {
        return {
          ok: false,
          error: 'Unable to register with this email. Sign in if you already have an account.',
          code: 'DUPLICATE',
        };
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      const now = Date.now();
      const challenge: OtpChallenge = {
        name,
        email,
        phone,
        village: village || 'Nashik District',
        code,
        expiresAt: now + 5 * 60 * 1000,
        resendAvailableAt: now + 60 * 1000,
        attemptsRemaining: 5,
      };
      setOtpChallenge(challenge);
      return { ok: true, data: challenge };
    },
    [state.users]
  );

  const verifyFarmerOtp = useCallback(
    (code: string): ActionResult<UserAccount> => {
      if (!otpChallenge) {
        return { ok: false, error: 'No active verification challenge.', code: 'NOT_FOUND' };
      }
      if (Date.now() > otpChallenge.expiresAt) {
        return { ok: false, error: 'OTP expired. Please request a new verification code.', code: 'VALIDATION' };
      }
      if (otpChallenge.attemptsRemaining <= 0) {
        return {
          ok: false,
          error: 'Maximum verification attempts exceeded. Request a new code.',
          code: 'FORBIDDEN',
        };
      }
      if (code.trim() !== otpChallenge.code) {
        const remaining = otpChallenge.attemptsRemaining - 1;
        setOtpChallenge((prev) => (prev ? { ...prev, attemptsRemaining: remaining } : null));
        return {
          ok: false,
          error: `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
          code: 'VALIDATION',
        };
      }

      const newUser: UserAccount = {
        id: `farmer-${Date.now()}`,
        tenantId: TENANT_ID,
        name: otpChallenge.name,
        email: otpChallenge.email,
        phone: otpChallenge.phone,
        village: otpChallenge.village,
        role: 'farmer',
        verified: true,
        tenantLabel: 'Farmer Portal',
      };

      const event: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: newUser.id,
        actorName: newUser.name,
        actorRole: 'farmer',
        action: 'Farmer OTP verified & registered',
        category: 'Auth',
        targetId: newUser.id,
        previousState: 'Unverified',
        newState: 'Verified Farmer',
        timestamp: formatNowIST(),
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        currentUserId: newUser.id,
        auditLog: [event, ...prev.auditLog],
      }));
      setOtpChallenge(null);
      notify(`Email verified! Welcome to FarmEase, ${newUser.name}.`, 'success');
      return { ok: true, data: newUser };
    },
    [otpChallenge, notify]
  );

  const resendFarmerOtp = useCallback((): ActionResult<OtpChallenge> => {
    if (!otpChallenge) {
      return { ok: false, error: 'No active registration to resend.', code: 'NOT_FOUND' };
    }
    const now = Date.now();
    if (now < otpChallenge.resendAvailableAt) {
      const waitSec = Math.ceil((otpChallenge.resendAvailableAt - now) / 1000);
      return {
        ok: false,
        error: `Please wait ${waitSec}s before requesting a new code.`,
        code: 'VALIDATION',
      };
    }
    const newCode = String(Math.floor(100000 + Math.random() * 900000));
    const updated: OtpChallenge = {
      ...otpChallenge,
      code: newCode,
      expiresAt: now + 5 * 60 * 1000,
      resendAvailableAt: now + 60 * 1000,
      attemptsRemaining: 5,
    };
    setOtpChallenge(updated);
    return { ok: true, data: updated };
  }, [otpChallenge]);

  const cancelOtpChallenge = useCallback(() => {
    setOtpChallenge(null);
  }, []);

  const bookSlot = useCallback(
    ({
      centreId,
      slotId,
      idempotencyKey,
    }: {
      centreId: string;
      slotId: string;
      idempotencyKey?: string;
    }): ActionResult<BookingQueueEntry> => {
      if (!currentUser || currentUser.role !== 'farmer') {
        return { ok: false, error: 'Only verified farmers can book slots.', code: 'FORBIDDEN' };
      }

      if (idempotencyKey) {
        const existingByKey = state.bookings.find(
          (b) => b.idempotencyKey === idempotencyKey && b.farmerId === currentUser.id
        );
        if (existingByKey) {
          return { ok: true, data: existingByKey };
        }
      }

      const centre = state.centres.find((c) => c.id === centreId && c.active);
      const slot = state.slots.find((s) => s.id === slotId && s.centreId === centreId);
      if (!centre || !slot) {
        return { ok: false, error: 'Selected procurement slot is unavailable.', code: 'NOT_FOUND' };
      }

      if (slot.status !== 'open' || slot.bookedCount >= slot.capacity) {
        return {
          ok: false,
          error: 'This time slot has reached capacity. Please pick another open window.',
          code: 'CAPACITY',
        };
      }

      // PRD A2: One active booking per farmer per centre/date
      const duplicate = state.bookings.find(
        (b) =>
          b.farmerId === currentUser.id &&
          b.centreId === centreId &&
          b.dateKey === slot.dateKey &&
          (b.state === 'Waiting' || b.state === 'Called' || b.state === 'In Progress')
      );
      if (duplicate) {
        return {
          ok: false,
          error: `You already have an active booking (${duplicate.token}) at ${centre.name} on ${slot.dateLabel}. Use "Postpone visit" to change your time slot.`,
          code: 'DUPLICATE',
        };
      }

      const dateCode = slot.dateKey.slice(8, 10) + slot.dateKey.slice(5, 7);
      const seqNum = String(state.bookings.filter((b) => b.centreId === centreId).length + 15).padStart(3, '0');
      const token = `${centre.code}-${dateCode}-${seqNum}`;
      const nowLabel = formatNowIST();

      const newBooking: BookingQueueEntry = {
        id: `bkg-${Date.now()}`,
        tenantId: TENANT_ID,
        token,
        farmerId: currentUser.id,
        farmerName: currentUser.name,
        centreId: centre.id,
        centreName: centre.name,
        slotId: slot.id,
        dateKey: slot.dateKey,
        dateLabel: slot.dateLabel,
        slotWindow: slot.windowLabel,
        gate: centre.gateLabel,
        state: 'Waiting',
        version: 1,
        createdAt: nowLabel,
        updatedAt: nowLabel,
        idempotencyKey,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'farmer',
        centreId: centre.id,
        action: 'Slot booking committed',
        category: 'Booking',
        targetId: token,
        newState: 'Waiting',
        reasonOrRef: `${slot.dateLabel} · ${slot.windowLabel}`,
        timestamp: nowLabel,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        slots: prev.slots.map((s) =>
          s.id === slot.id
            ? {
                ...s,
                bookedCount: s.bookedCount + 1,
                status: s.bookedCount + 1 >= s.capacity ? 'full' : 'open',
              }
            : s
        ),
        bookings: [newBooking, ...prev.bookings],
        lastRefreshedAt: nowLabel,
        auditLog: [audit, ...prev.auditLog],
      }));

      notify(`Slot reserved! Your queue token is ${token}.`, 'success');
      return { ok: true, data: newBooking };
    },
    [currentUser, state.bookings, state.centres, state.slots, notify]
  );

  const postponeBooking = useCallback(
    ({
      bookingId,
      targetSlotId,
    }: {
      bookingId: string;
      targetSlotId: string;
    }): ActionResult<BookingQueueEntry> => {
      if (!currentUser || currentUser.role !== 'farmer') {
        return { ok: false, error: 'Only the booking owner can postpone a visit.', code: 'FORBIDDEN' };
      }

      const source = state.bookings.find((b) => b.id === bookingId && b.farmerId === currentUser.id);
      if (!source) {
        return { ok: false, error: 'Booking record not found.', code: 'NOT_FOUND' };
      }

      if (source.state !== 'Waiting') {
        return {
          ok: false,
          error: `Cannot postpone token ${source.token} because its current status is ${source.state}.`,
          code: 'CONFLICT',
        };
      }

      if (source.slotId === targetSlotId) {
        return {
          ok: false,
          error: 'Please choose a different time slot or date.',
          code: 'VALIDATION',
        };
      }

      const targetSlot = state.slots.find(
        (s) => s.id === targetSlotId && s.centreId === source.centreId
      );
      const centre = state.centres.find((c) => c.id === source.centreId);
      if (!targetSlot || !centre) {
        return { ok: false, error: 'Destination slot is unavailable.', code: 'NOT_FOUND' };
      }

      if (targetSlot.status !== 'open' || targetSlot.bookedCount >= targetSlot.capacity) {
        return {
          ok: false,
          error: 'Destination slot is full. Your original reservation remains valid.',
          code: 'CAPACITY',
        };
      }

      // Check if farmer already has another active booking on target date at same centre
      if (targetSlot.dateKey !== source.dateKey) {
        const conflictOnTargetDate = state.bookings.find(
          (b) =>
            b.id !== source.id &&
            b.farmerId === currentUser.id &&
            b.centreId === source.centreId &&
            b.dateKey === targetSlot.dateKey &&
            (b.state === 'Waiting' || b.state === 'Called' || b.state === 'In Progress')
        );
        if (conflictOnTargetDate) {
          return {
            ok: false,
            error: `You already have an active token (${conflictOnTargetDate.token}) on ${targetSlot.dateLabel}.`,
            code: 'DUPLICATE',
          };
        }
      }

      const dateCode = targetSlot.dateKey.slice(8, 10) + targetSlot.dateKey.slice(5, 7);
      const seqNum = String(
        state.bookings.filter((b) => b.centreId === source.centreId).length + 18
      ).padStart(3, '0');
      const newToken = `${centre.code}-${dateCode}-${seqNum}`;
      const nowLabel = formatNowIST();

      const replacement: BookingQueueEntry = {
        id: `bkg-${Date.now()}`,
        tenantId: TENANT_ID,
        token: newToken,
        farmerId: currentUser.id,
        farmerName: currentUser.name,
        centreId: source.centreId,
        centreName: source.centreName,
        slotId: targetSlot.id,
        dateKey: targetSlot.dateKey,
        dateLabel: targetSlot.dateLabel,
        slotWindow: targetSlot.windowLabel,
        gate: source.gate,
        state: 'Waiting',
        version: 1,
        createdAt: nowLabel,
        updatedAt: nowLabel,
        supersedesToken: source.token,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'farmer',
        centreId: source.centreId,
        action: 'Booking postponed',
        category: 'Booking',
        targetId: `${source.token} → ${newToken}`,
        previousState: 'Waiting',
        newState: 'Superseded',
        reasonOrRef: `Moved to ${targetSlot.dateLabel}, ${targetSlot.windowLabel}`,
        timestamp: nowLabel,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        slots: prev.slots.map((s) => {
          if (s.id === source.slotId) {
            const nextCount = Math.max(0, s.bookedCount - 1);
            return { ...s, bookedCount: nextCount, status: nextCount < s.capacity ? 'open' : 'full' };
          }
          if (s.id === targetSlot.id) {
            const nextCount = s.bookedCount + 1;
            return { ...s, bookedCount: nextCount, status: nextCount >= s.capacity ? 'full' : 'open' };
          }
          return s;
        }),
        bookings: [
          replacement,
          ...prev.bookings.map((b) =>
            b.id === source.id
              ? {
                  ...b,
                  state: 'Superseded' as const,
                  version: b.version + 1,
                  updatedAt: nowLabel,
                  supersededByToken: newToken,
                }
              : b
          ),
        ],
        lastRefreshedAt: nowLabel,
        auditLog: [audit, ...prev.auditLog],
      }));

      notify(`Visit postponed. New token ${newToken} is active; ${source.token} is superseded.`, 'success');
      return { ok: true, data: replacement };
    },
    [currentUser, state.bookings, state.slots, state.centres, notify]
  );

  const callQueueEntry = useCallback(
    (bookingId: string, expectedVersion: number): ActionResult<BookingQueueEntry> => {
      if (!currentUser || currentUser.role !== 'officer') {
        return { ok: false, error: 'Officer permission required.', code: 'FORBIDDEN' };
      }
      const entry = state.bookings.find((b) => b.id === bookingId);
      if (!entry || entry.centreId !== currentUser.assignedCentreId) {
        return { ok: false, error: 'Queue entry outside assigned centre scope.', code: 'FORBIDDEN' };
      }
      if (entry.version !== expectedVersion || entry.state !== 'Waiting') {
        return {
          ok: false,
          error: 'Queue entry changed by another action. Please refresh the queue.',
          code: 'CONFLICT',
        };
      }

      const nowFull = formatNowIST();
      const nowTime = formatTimeOnlyIST();
      const updated: BookingQueueEntry = {
        ...entry,
        state: 'Called',
        version: entry.version + 1,
        calledAt: nowTime,
        updatedAt: nowFull,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'officer',
        centreId: entry.centreId,
        action: 'Queue entry called',
        category: 'Queue',
        targetId: entry.token,
        previousState: 'Waiting',
        newState: 'Called',
        timestamp: nowFull,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
        lastRefreshedAt: nowFull,
        auditLog: [audit, ...prev.auditLog],
      }));
      notify(`Called ${entry.farmerName} (${entry.token}).`, 'success');
      return { ok: true, data: updated };
    },
    [currentUser, state.bookings, notify]
  );

  const startProcurement = useCallback(
    (bookingId: string, expectedVersion: number): ActionResult<BookingQueueEntry> => {
      if (!currentUser || currentUser.role !== 'officer') {
        return { ok: false, error: 'Officer permission required.', code: 'FORBIDDEN' };
      }
      const entry = state.bookings.find((b) => b.id === bookingId);
      if (!entry || entry.centreId !== currentUser.assignedCentreId) {
        return { ok: false, error: 'Queue entry outside assigned centre scope.', code: 'FORBIDDEN' };
      }
      if (entry.version !== expectedVersion || entry.state !== 'Called') {
        return {
          ok: false,
          error: 'Only a Called entry at the current version can start procurement.',
          code: 'CONFLICT',
        };
      }

      const nowFull = formatNowIST();
      const nowTime = formatTimeOnlyIST();
      const updated: BookingQueueEntry = {
        ...entry,
        state: 'In Progress',
        version: entry.version + 1,
        startedAt: nowTime,
        updatedAt: nowFull,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'officer',
        centreId: entry.centreId,
        action: 'Procurement started',
        category: 'Queue',
        targetId: entry.token,
        previousState: 'Called',
        newState: 'In Progress',
        timestamp: nowFull,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
        lastRefreshedAt: nowFull,
        auditLog: [audit, ...prev.auditLog],
      }));
      notify(`Procurement started for ${entry.farmerName} (${entry.token}).`, 'success');
      return { ok: true, data: updated };
    },
    [currentUser, state.bookings, notify]
  );

  const skipQueueEntry = useCallback(
    (bookingId: string, expectedVersion: number, reason: string): ActionResult<BookingQueueEntry> => {
      if (!currentUser || currentUser.role !== 'officer') {
        return { ok: false, error: 'Officer permission required.', code: 'FORBIDDEN' };
      }
      const trimmedReason = reason.trim();
      if (!trimmedReason) {
        return { ok: false, error: 'An approved skip reason is required.', code: 'VALIDATION' };
      }
      const entry = state.bookings.find((b) => b.id === bookingId);
      if (!entry || entry.centreId !== currentUser.assignedCentreId) {
        return { ok: false, error: 'Queue entry outside assigned centre scope.', code: 'FORBIDDEN' };
      }
      if (
        entry.version !== expectedVersion ||
        (entry.state !== 'Waiting' && entry.state !== 'Called')
      ) {
        return {
          ok: false,
          error: 'Only Waiting or Called entries at the current version can be skipped.',
          code: 'CONFLICT',
        };
      }

      const nowFull = formatNowIST();
      const updated: BookingQueueEntry = {
        ...entry,
        state: 'Skipped',
        version: entry.version + 1,
        skippedAt: nowFull,
        skipReason: trimmedReason,
        updatedAt: nowFull,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'officer',
        centreId: entry.centreId,
        action: 'Queue entry skipped',
        category: 'Queue',
        targetId: entry.token,
        previousState: entry.state,
        newState: 'Skipped',
        reasonOrRef: trimmedReason,
        timestamp: nowFull,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
        lastRefreshedAt: nowFull,
        auditLog: [audit, ...prev.auditLog],
      }));
      notify(`Entry ${entry.token} marked Skipped (${trimmedReason}).`, 'info');
      return { ok: true, data: updated };
    },
    [currentUser, state.bookings, notify]
  );

  const completeProcurement = useCallback(
    (input: {
      bookingId: string;
      expectedVersion: number;
      commodity: string;
      quantityQtl: number;
      qualityGrade: 'FAQ' | 'Grade A' | 'Grade B';
      moisturePct?: number;
      notes?: string;
    }): ActionResult<{ procurement: ProcurementRecord; payment: PaymentRecord }> => {
      if (!currentUser || currentUser.role !== 'officer') {
        return { ok: false, error: 'Officer permission required.', code: 'FORBIDDEN' };
      }
      const entry = state.bookings.find((b) => b.id === input.bookingId);
      if (!entry || entry.centreId !== currentUser.assignedCentreId) {
        return { ok: false, error: 'Queue entry outside assigned centre scope.', code: 'FORBIDDEN' };
      }
      if (entry.version !== input.expectedVersion || entry.state !== 'In Progress') {
        return {
          ok: false,
          error: 'Only an In Progress entry at the current version can be completed.',
          code: 'CONFLICT',
        };
      }
      if (!input.commodity.trim() || !Number.isFinite(input.quantityQtl) || input.quantityQtl <= 0) {
        return {
          ok: false,
          error: 'Enter a valid commodity and positive net quantity in quintals (qtl).',
          code: 'VALIDATION',
        };
      }

      const nowFull = formatNowIST();
      const nextNum = 8842 + state.procurements.length - 46;
      const recordNumber = `PRC-2026-${Math.max(8842, nextNum)}`;
      const procurementId = `prc-${Date.now()}`;
      const paymentId = `pay-${Date.now()}`;

      const procurement: ProcurementRecord = {
        id: procurementId,
        tenantId: TENANT_ID,
        recordNumber,
        bookingId: entry.id,
        token: entry.token,
        farmerId: entry.farmerId,
        farmerName: entry.farmerName,
        centreId: entry.centreId,
        centreName: entry.centreName,
        dateKey: entry.dateKey,
        dateLabel: entry.dateLabel,
        commodity: input.commodity.trim(),
        quantityQtl: Math.round(input.quantityQtl * 10) / 10,
        qualityGrade: input.qualityGrade,
        moisturePct: input.moisturePct,
        officerId: currentUser.id,
        officerName: `Officer ${currentUser.name}`,
        completedAt: nowFull,
        notes: input.notes?.trim() || undefined,
      };

      const shortOfficer = currentUser.name.split(' ')[0] + ' ' + (currentUser.name.split(' ')[1]?.[0] ?? '') + '.';
      const payment: PaymentRecord = {
        id: paymentId,
        tenantId: TENANT_ID,
        procurementId,
        recordNumber,
        token: entry.token,
        bookingId: entry.id,
        farmerId: entry.farmerId,
        farmerName: entry.farmerName,
        centreId: entry.centreId,
        centreName: entry.centreName,
        dateKey: entry.dateKey,
        dateLabel: entry.dateLabel,
        commodity: procurement.commodity,
        quantityQtl: procurement.quantityQtl,
        qualityGrade: procurement.qualityGrade,
        completedBy: `Officer ${shortOfficer}`,
        status: 'Pending',
        createdAt: nowFull,
        updatedAt: nowFull,
        version: 1,
      };

      const completedBooking: BookingQueueEntry = {
        ...entry,
        state: 'Completed',
        version: entry.version + 1,
        completedAt: nowFull,
        updatedAt: nowFull,
        procurementId,
        paymentId,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'officer',
        centreId: entry.centreId,
        action: 'Procurement completed & Pending payment created',
        category: 'Procurement',
        targetId: `${recordNumber} (${entry.token})`,
        previousState: 'In Progress',
        newState: 'Completed',
        reasonOrRef: `${procurement.quantityQtl} qtl ${procurement.commodity}`,
        timestamp: nowFull,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === entry.id ? completedBooking : b)),
        procurements: [procurement, ...prev.procurements],
        payments: [payment, ...prev.payments],
        lastRefreshedAt: nowFull,
        auditLog: [audit, ...prev.auditLog],
      }));

      notify(
        `Procurement ${recordNumber} recorded (${procurement.quantityQtl} qtl ${procurement.commodity}). Pending payment created.`,
        'success'
      );
      return { ok: true, data: { procurement, payment } };
    },
    [currentUser, state.bookings, state.procurements.length, notify]
  );

  const markPaymentPaid = useCallback(
    ({
      paymentId,
      expectedVersion,
      evidenceRef,
    }: {
      paymentId: string;
      expectedVersion: number;
      evidenceRef: string;
    }): ActionResult<PaymentRecord> => {
      if (!currentUser || currentUser.role !== 'admin') {
        return { ok: false, error: 'Administrator permission required.', code: 'FORBIDDEN' };
      }

      const ref = evidenceRef.trim();
      if (!ref || ref.length < 4) {
        return {
          ok: false,
          error: 'Enter a valid external payment evidence reference (e.g. UTR-HDFC202612039941).',
          code: 'VALIDATION',
        };
      }

      const record = state.payments.find((p) => p.id === paymentId);
      if (!record) {
        return { ok: false, error: 'Payment record not found.', code: 'NOT_FOUND' };
      }

      // Idempotent replay check (FR-ADM-03)
      if (record.status === 'Paid') {
        if (record.evidenceRef === ref) {
          return { ok: true, data: record };
        }
        return {
          ok: false,
          error: 'This record is already verified Paid and locked. Conflicting update rejected.',
          code: 'CONFLICT',
        };
      }

      if (record.version !== expectedVersion) {
        return {
          ok: false,
          error: 'Payment record version conflict. Refresh records and verify before retrying.',
          code: 'CONFLICT',
        };
      }

      const nowFull = formatNowIST();
      const updated: PaymentRecord = {
        ...record,
        status: 'Paid',
        evidenceRef: ref,
        verifiedBy: currentUser.name,
        verifiedAt: nowFull,
        updatedAt: nowFull,
        version: record.version + 1,
      };

      const audit: AuditEvent = {
        id: `aud-${Date.now()}`,
        tenantId: TENANT_ID,
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: 'admin',
        centreId: record.centreId,
        action: 'Payment verified as Paid',
        category: 'Payment',
        targetId: record.recordNumber,
        previousState: 'Pending',
        newState: 'Paid',
        reasonOrRef: ref,
        timestamp: nowFull,
        requestId: makeReqId(),
        outcome: 'Success',
      };

      setState((prev) => ({
        ...prev,
        payments: prev.payments.map((p) => (p.id === paymentId ? updated : p)),
        lastRefreshedAt: nowFull,
        auditLog: [audit, ...prev.auditLog],
      }));
      notify(`${record.recordNumber} marked Paid (${ref}) and logged to audit trail.`, 'success');
      return { ok: true, data: updated };
    },
    [currentUser, state.payments, notify]
  );

  const refreshData = useCallback(() => {
    const nowFull = formatNowIST();
    setState((prev) => ({ ...prev, lastRefreshedAt: nowFull }));
    return nowFull;
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    setOtpChallenge(null);
    notify('Demo data restored to initial Nashik FPO state.', 'info');
  }, [notify]);

  const value: FarmEaseContextValue = {
    users: state.users,
    currentUser,
    language: state.language,
    setLanguage,
    toggleLanguage,
    centres: state.centres,
    slots: state.slots,
    bookings: state.bookings,
    procurements: state.procurements,
    payments: state.payments,
    auditLog: state.auditLog,
    lastRefreshedAt: state.lastRefreshedAt,
    otpChallenge,
    toastMessage,
    clearToast,
    notify,
    signInAsUser,
    signInWithCredentials,
    signOut,
    startFarmerRegistration,
    verifyFarmerOtp,
    resendFarmerOtp,
    cancelOtpChallenge,
    bookSlot,
    postponeBooking,
    callQueueEntry,
    startProcurement,
    skipQueueEntry,
    completeProcurement,
    markPaymentPaid,
    refreshData,
    resetDemoData,
  };

  return <FarmEaseContext.Provider value={value}>{children}</FarmEaseContext.Provider>;
}

export function useFarmEase() {
  const ctx = useContext(FarmEaseContext);
  if (!ctx) {
    throw new Error('useFarmEase must be used within FarmEaseProvider');
  }
  return ctx;
}

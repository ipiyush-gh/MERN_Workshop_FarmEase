import { DEFAULT_TENANT_ID, PAYMENT_STATUS, QUEUE_STATES, ROLES, SLOT_STATUS, USER_STATUS } from '../constants/enums.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { bookingRepository } from '../repositories/bookingRepository.js';
import { centreRepository } from '../repositories/centreRepository.js';
import { platformRepository } from '../repositories/platformRepository.js';
import { procurementRepository } from '../repositories/procurementRepository.js';
import { hashPassword } from '../utils/crypto.js';
import { formatNowIST, getDateKeyIST } from '../utils/istTime.js';

function addDaysDateKey(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  const key = getDateKeyIST(d);
  const label = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(d);
  const shortEn = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(d);
  return { key, label, shortEn };
}

export async function seedPilotData({ defaultPassword = 'FarmEase@2026' } = {}) {
  const tenantId = DEFAULT_TENANT_ID;
  const ctx = { tenantId };

  await platformRepository.upsertOrganization({
    id: tenantId,
    name: 'Nashik FPO',
    status: 'active',
  });

  const centres = [
    {
      id: 'centre-lasalgaon',
      tenantId,
      code: 'NSK',
      name: 'Lasalgaon Main Centre',
      nameMr: 'लासलगाव मुख्य केंद्र',
      location: 'Niphad Taluka • Onion & Maize',
      locationMr: 'निफाड तालुका • कांदा आणि मका',
      crops: 'Onion & Maize',
      cropsMr: 'कांदा आणि मका',
      deskPhone: '+91 2550 266 104',
      operatingHours: '08:30 AM – 05:30 PM IST',
      gateLabel: 'Gate A',
      postponeCutoffMinutes: 0,
      active: true,
    },
    {
      id: 'centre-pimpalgaon',
      tenantId,
      code: 'PMP',
      name: 'Pimpalgaon Baswant Yard',
      nameMr: 'पिंपळगाव बसवंत यार्ड',
      location: 'NH-3 Highway • Onion & Tomato',
      locationMr: 'NH-३ महामार्ग • कांदा आणि टोमॅटो',
      crops: 'Onion & Tomato',
      cropsMr: 'कांदा आणि टोमॅटो',
      deskPhone: '+91 2550 251 208',
      operatingHours: '08:30 AM – 05:30 PM IST',
      gateLabel: 'Gate B',
      postponeCutoffMinutes: 0,
      active: true,
    },
    {
      id: 'centre-yeola',
      tenantId,
      code: 'YEO',
      name: 'Yeola Mandi Centre',
      nameMr: 'येवला मंडी केंद्र',
      location: 'Yeola East • Soybean & Onion',
      locationMr: 'येवला पूर्व • सोयाबीन आणि कांदा',
      crops: 'Soybean & Onion',
      cropsMr: 'सोयाबीन आणि कांदा',
      deskPhone: '+91 2559 224 190',
      operatingHours: '09:00 AM – 05:00 PM IST',
      gateLabel: 'Gate 1',
      postponeCutoffMinutes: 0,
      active: true,
    },
  ];

  for (const c of centres) {
    await centreRepository.upsertCentre(ctx, c);
  }

  const passwordHash = await hashPassword(defaultPassword);
  const users = [
    {
      id: 'farmer-asha',
      tenantId,
      name: 'Ashabai Deshmukh',
      email: 'ashabai.deshmukh@nashikfpo.in',
      phone: '+91 98234 55102',
      village: 'Vinchur, Niphad',
      passwordHash,
      role: ROLES.FARMER,
      verified: true,
      status: USER_STATUS.ACTIVE,
      tenantLabel: 'Farmer Portal',
    },
    {
      id: 'farmer-rahul',
      tenantId,
      name: 'Rahul Patil',
      email: 'rahul.patil@nashikfpo.in',
      phone: '+91 97651 22480',
      village: 'Chandwad',
      passwordHash,
      role: ROLES.FARMER,
      verified: true,
      status: USER_STATUS.ACTIVE,
      tenantLabel: 'Farmer Portal',
    },
    {
      id: 'officer-suresh',
      tenantId,
      name: 'Suresh Kulkarni',
      email: 'suresh.kulkarni@lasalgaon.farmease.in',
      phone: '+91 2550 266 104',
      passwordHash,
      role: ROLES.OFFICER,
      verified: true,
      status: USER_STATUS.ACTIVE,
      assignedCentreId: 'centre-lasalgaon',
      assignedCentreLabel: 'Officer • Lasalgaon Main',
      tenantLabel: 'Officer • Lasalgaon Main',
    },
    {
      id: 'admin-meena',
      tenantId,
      name: 'Meena Deshpande',
      email: 'meena.deshpande@nashikfpo.farmease.in',
      phone: '+91 253 240 8810',
      passwordHash,
      role: ROLES.ADMIN,
      verified: true,
      status: USER_STATUS.ACTIVE,
      tenantLabel: 'Tenant Admin • Nashik FPO',
    },
  ];

  for (const u of users) {
    const existing = await platformRepository.findUserByEmail(u.email);
    if (!existing) {
      await platformRepository.createUser(u);
    }
    await platformRepository.upsertMembership({
      id: `mem-${u.id}`,
      userId: u.id,
      tenantId,
      role: u.role,
      status: 'active',
      provisionedBy: 'seed-script',
    });
    if (u.role === ROLES.OFFICER && u.assignedCentreId) {
      await platformRepository.upsertStaffAssignment({
        id: `asg-${u.id}`,
        userId: u.id,
        tenantId,
        centreId: u.assignedCentreId,
        role: ROLES.OFFICER,
        status: 'active',
        assignedBy: 'seed-script',
      });
    }
  }

  const today = addDaysDateKey(0);
  const tomorrow = addDaysDateKey(1);

  const slots = [
    {
      id: 'slot-nsk-today-1',
      tenantId,
      centreId: 'centre-lasalgaon',
      dateKey: today.key,
      dateLabel: today.label,
      dateShortLabel: `${today.shortEn} (Today)`,
      dateShortLabelMr: `${today.shortEn} (आज)`,
      windowLabel: '09:00 AM – 11:00 AM',
      startTimeMinutes: 540,
      endTimeMinutes: 660,
      weighbridge: 'Weighbridge 1',
      weighbridgeMr: 'वेब्रिज १',
      capacity: 30,
      bookedCount: 30,
      status: SLOT_STATUS.FULL,
    },
    {
      id: 'slot-nsk-today-2',
      tenantId,
      centreId: 'centre-lasalgaon',
      dateKey: today.key,
      dateLabel: today.label,
      dateShortLabel: `${today.shortEn} (Today)`,
      dateShortLabelMr: `${today.shortEn} (आज)`,
      windowLabel: '11:30 AM – 01:30 PM',
      startTimeMinutes: 690,
      endTimeMinutes: 810,
      weighbridge: 'Weighbridge 2',
      weighbridgeMr: 'वेब्रिज २',
      capacity: 30,
      bookedCount: 16,
      status: SLOT_STATUS.OPEN,
    },
    {
      id: 'slot-nsk-tomorrow-1',
      tenantId,
      centreId: 'centre-lasalgaon',
      dateKey: tomorrow.key,
      dateLabel: tomorrow.label,
      dateShortLabel: tomorrow.shortEn,
      dateShortLabelMr: tomorrow.shortEn,
      windowLabel: '09:00 AM – 11:00 AM',
      startTimeMinutes: 540,
      endTimeMinutes: 660,
      weighbridge: 'Weighbridge 1',
      weighbridgeMr: 'वेब्रिज १',
      capacity: 30,
      bookedCount: 5,
      status: SLOT_STATUS.OPEN,
    },
    {
      id: 'slot-pmp-today-1',
      tenantId,
      centreId: 'centre-pimpalgaon',
      dateKey: today.key,
      dateLabel: today.label,
      dateShortLabel: `${today.shortEn} (Today)`,
      dateShortLabelMr: `${today.shortEn} (आज)`,
      windowLabel: '11:30 AM – 01:30 PM',
      startTimeMinutes: 690,
      endTimeMinutes: 810,
      weighbridge: 'Weighbridge B',
      weighbridgeMr: 'वेब्रिज B',
      capacity: 25,
      bookedCount: 17,
      status: SLOT_STATUS.OPEN,
    },
  ];

  for (const s of slots) {
    await centreRepository.upsertSlot(ctx, s);
  }

  const nowLabel = formatNowIST();
  const existingBookings = await bookingRepository.findAllForTenant(ctx);
  if (existingBookings.length === 0) {
    await bookingRepository.createBooking(ctx, {
      id: 'bkg-nsk-014',
      tenantId,
      token: 'NSK-SEED-014',
      farmerId: 'farmer-asha',
      farmerName: 'Ashabai Deshmukh',
      centreId: 'centre-lasalgaon',
      centreName: 'Lasalgaon Main Centre',
      slotId: 'slot-nsk-today-2',
      dateKey: today.key,
      dateLabel: today.label,
      slotWindow: '11:30 AM – 01:30 PM',
      gate: 'Gate A',
      state: QUEUE_STATES.WAITING,
      version: 1,
      createdAt: nowLabel,
      updatedAt: nowLabel,
      createdAtIso: new Date(),
      updatedAtIso: new Date(),
    });

    await bookingRepository.createBooking(ctx, {
      id: 'bkg-nsk-012',
      tenantId,
      token: 'NSK-SEED-012',
      farmerId: 'farmer-rahul',
      farmerName: 'Rahul Patil',
      centreId: 'centre-lasalgaon',
      centreName: 'Lasalgaon Main Centre',
      slotId: 'slot-nsk-today-1',
      dateKey: today.key,
      dateLabel: today.label,
      slotWindow: '09:00 AM – 11:00 AM',
      gate: 'Gate A',
      state: QUEUE_STATES.IN_PROGRESS,
      version: 3,
      createdAt: nowLabel,
      updatedAt: nowLabel,
      calledAt: '10:03 AM IST',
      startedAt: '10:08 AM IST',
      createdAtIso: new Date(),
      updatedAtIso: new Date(),
    });

    await bookingRepository.createBooking(ctx, {
      id: 'bkg-las-comp-1',
      tenantId,
      token: 'NSK-SEED-009',
      farmerId: 'farmer-asha',
      farmerName: 'Ashabai Deshmukh',
      centreId: 'centre-lasalgaon',
      centreName: 'Lasalgaon Main Centre',
      slotId: 'slot-nsk-today-1',
      dateKey: '2026-11-28',
      dateLabel: '28 Nov 2026',
      slotWindow: '09:00 AM – 11:00 AM',
      gate: 'Gate A',
      state: QUEUE_STATES.COMPLETED,
      version: 4,
      createdAt: '28 Nov 2026, 09:00 AM IST',
      updatedAt: '28 Nov 2026, 09:58 AM IST',
      completedAt: '28 Nov 2026, 09:58 AM IST',
      procurementId: 'prc-las-1',
      paymentId: 'pay-las-1',
      createdAtIso: new Date('2026-11-28T04:00:00Z'),
      updatedAtIso: new Date('2026-11-28T04:28:00Z'),
    });

    await procurementRepository.createProcurement(ctx, {
      id: 'prc-las-1',
      tenantId,
      recordNumber: 'PRC-2026-8841',
      bookingId: 'bkg-las-comp-1',
      token: 'NSK-SEED-009',
      farmerId: 'farmer-asha',
      farmerName: 'Ashabai Deshmukh',
      centreId: 'centre-lasalgaon',
      centreName: 'Lasalgaon Main Centre',
      dateKey: '2026-11-28',
      dateLabel: '28 Nov 2026',
      commodity: 'Onion',
      quantityQtl: 18.4,
      qualityGrade: 'Grade A',
      moisturePct: 11.5,
      officerId: 'officer-suresh',
      officerName: 'Officer Suresh Kulkarni',
      completedAt: '28 Nov 2026, 09:58 AM IST',
      createdAtIso: new Date('2026-11-28T04:28:00Z'),
    });

    await procurementRepository.createPayment(ctx, {
      id: 'pay-las-1',
      tenantId,
      procurementId: 'prc-las-1',
      recordNumber: 'PRC-2026-8841',
      token: 'NSK-SEED-009',
      bookingId: 'bkg-las-comp-1',
      farmerId: 'farmer-asha',
      farmerName: 'Ashabai Deshmukh',
      centreId: 'centre-lasalgaon',
      centreName: 'Lasalgaon Main Centre',
      dateKey: '2026-11-28',
      dateLabel: '28 Nov 2026',
      commodity: 'Onion',
      quantityQtl: 18.4,
      qualityGrade: 'Grade A',
      completedBy: 'Officer Suresh K.',
      status: PAYMENT_STATUS.PENDING,
      createdAt: '28 Nov 2026, 09:58 AM IST',
      updatedAt: '28 Nov 2026, 09:58 AM IST',
      createdAtIso: new Date('2026-11-28T04:28:00Z'),
      updatedAtIso: new Date('2026-11-28T04:28:00Z'),
      version: 1,
    });

    await auditRepository.append(ctx, {
      id: 'aud-seed-1',
      tenantId,
      actorId: 'seed-script',
      actorName: 'System Seed',
      actorRole: 'system',
      action: 'Pilot baseline seeded',
      category: 'Auth',
      targetId: tenantId,
      newState: 'Active',
      timestamp: nowLabel,
      timestampIso: new Date(),
      requestId: 'req-seed',
      outcome: 'Success',
    });
  }
}

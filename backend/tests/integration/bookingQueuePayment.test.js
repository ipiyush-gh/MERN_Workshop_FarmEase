import '../fixtures/initTestEnv.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../../src/config/env.js';
import { drainOutboxOnce, _getTestTelemetrySink } from '../../src/jobs/outboxWorker.js';
import { outboxRepository } from '../../src/repositories/outboxRepository.js';
import { getDateKeyIST } from '../../src/utils/istTime.js';
import { CookieClient, startTestServer } from '../fixtures/testHelpers.js';

test('Concurrent final slot booking, idempotency, A2 duplicate check, and atomic postponement', async () => {
  const srv = await startTestServer();
  try {
    const opsClient = new CookieClient(srv.baseUrl);
    const todayKey = getDateKeyIST();
    const tomorrowKey = getDateKeyIST(new Date(Date.now() + 86400000));

    // Create a slot with capacity=1 at Yeola for today, and a full slot + open slot for tomorrow
    await opsClient.request('/ops/slots', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        id: 'slot-yeo-race-1',
        tenantId: 'nashik-fpo',
        centreId: 'centre-yeola',
        dateKey: todayKey,
        dateLabel: 'Today',
        windowLabel: '10:00 AM – 12:00 PM',
        startTimeMinutes: 600,
        endTimeMinutes: 720,
        weighbridge: 'Weighbridge 1',
        capacity: 1,
        status: 'open',
      },
    });

    await opsClient.request('/ops/slots', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        id: 'slot-yeo-full-2',
        tenantId: 'nashik-fpo',
        centreId: 'centre-yeola',
        dateKey: tomorrowKey,
        dateLabel: 'Tomorrow',
        windowLabel: '10:00 AM – 12:00 PM',
        startTimeMinutes: 600,
        endTimeMinutes: 720,
        weighbridge: 'Weighbridge 1',
        capacity: 1,
        status: 'closed',
      },
    });

    await opsClient.request('/ops/slots', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        id: 'slot-yeo-open-3',
        tenantId: 'nashik-fpo',
        centreId: 'centre-yeola',
        dateKey: tomorrowKey,
        dateLabel: 'Tomorrow',
        windowLabel: '02:00 PM – 04:00 PM',
        startTimeMinutes: 840,
        endTimeMinutes: 960,
        weighbridge: 'Weighbridge 2',
        capacity: 5,
        status: 'open',
      },
    });

    const ashaClient = new CookieClient(srv.baseUrl);
    const rahulClient = new CookieClient(srv.baseUrl);
    await ashaClient.login('ashabai.deshmukh@nashikfpo.in');
    await rahulClient.login('rahul.patil@nashikfpo.in');

    // 1. Concurrent booking race for the single remaining capacity unit
    const [r1, r2] = await Promise.all([
      ashaClient.request('/bookings', {
        method: 'POST',
        body: { centreId: 'centre-yeola', slotId: 'slot-yeo-race-1', idempotencyKey: 'idem-asha-1' },
      }),
      rahulClient.request('/bookings', {
        method: 'POST',
        body: { centreId: 'centre-yeola', slotId: 'slot-yeo-race-1', idempotencyKey: 'idem-rahul-1' },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);
    const winnerClient = r1.status === 201 ? ashaClient : rahulClient;
    const winnerRes = r1.status === 201 ? r1 : r2;
    const winnerKey = r1.status === 201 ? 'idem-asha-1' : 'idem-rahul-1';
    const winnerBooking = winnerRes.body.data.booking;
    assert.equal(winnerBooking.state, 'Waiting');

    // 2. Idempotent retry returns original booking & token with 200
    const retryRes = await winnerClient.request('/bookings', {
      method: 'POST',
      body: { centreId: 'centre-yeola', slotId: 'slot-yeo-race-1', idempotencyKey: winnerKey },
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.body.data.booking.token, winnerBooking.token);

    // 3. PRD A2 duplicate active booking on same centre/date rejected
    const secondSlotSameDay = await opsClient.request('/ops/slots', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        id: 'slot-yeo-same-day-2',
        tenantId: 'nashik-fpo',
        centreId: 'centre-yeola',
        dateKey: todayKey,
        dateLabel: 'Today',
        windowLabel: '03:00 PM – 05:00 PM',
        startTimeMinutes: 900,
        endTimeMinutes: 1020,
        weighbridge: 'Weighbridge 2',
        capacity: 5,
        status: 'open',
      },
    });
    assert.equal(secondSlotSameDay.status, 200);

    const dupBookingRes = await winnerClient.request('/bookings', {
      method: 'POST',
      body: { centreId: 'centre-yeola', slotId: 'slot-yeo-same-day-2' },
    });
    assert.equal(dupBookingRes.status, 409);
    assert.equal(dupBookingRes.body.code, 'DUPLICATE_ACTIVE_BOOKING');

    // 4. Postpone to closed/unavailable slot fails atomically; original remains Waiting
    const failPostpone = await winnerClient.request(`/bookings/${winnerBooking.id}/postpone`, {
      method: 'POST',
      body: { targetSlotId: 'slot-yeo-full-2' },
    });
    assert.equal(failPostpone.status, 409);
    const checkOrig = await winnerClient.request(`/bookings/${winnerBooking.id}`);
    assert.equal(checkOrig.body.data.booking.state, 'Waiting');

    // 5. Postpone to open slot succeeds atomically and frees source slot capacity
    const okPostpone = await winnerClient.request(`/bookings/${winnerBooking.id}/postpone`, {
      method: 'POST',
      body: { targetSlotId: 'slot-yeo-open-3' },
    });
    assert.equal(okPostpone.status, 200);
    assert.equal(okPostpone.body.data.supersededBooking.state, 'Superseded');
    assert.equal(
      okPostpone.body.data.supersededBooking.supersededByToken,
      okPostpone.body.data.replacementBooking.token
    );
    assert.equal(okPostpone.body.data.replacementBooking.state, 'Waiting');

    // Source slot is open again (capacity 1, bookedCount 0)
    const yeolaSlots = await winnerClient.request(`/centres/centre-yeola/slots?dateKey=${todayKey}`);
    const releasedSlot = yeolaSlots.body.data.slots.find((s) => s.id === 'slot-yeo-race-1');
    assert.equal(releasedSlot.bookedCount, 0);
    assert.equal(releasedSlot.status, 'open');
  } finally {
    await srv.close();
  }
});

test('Officer queue version guards, procurement completion, admin payment verification, and outbox worker', async () => {
  const srv = await startTestServer();
  try {
    const officerClient = new CookieClient(srv.baseUrl);
    const adminClient = new CookieClient(srv.baseUrl);
    const ashaClient = new CookieClient(srv.baseUrl);

    await officerClient.login('suresh.kulkarni@lasalgaon.farmease.in');
    await adminClient.login('meena.deshpande@nashikfpo.farmease.in');
    await ashaClient.login('ashabai.deshmukh@nashikfpo.in');

    // 1. Concurrent officer calls on bkg-nsk-014 (version 1): only one wins
    const [c1, c2] = await Promise.all([
      officerClient.request('/officer/queue/bkg-nsk-014/call', {
        method: 'POST',
        body: { expectedVersion: 1 },
      }),
      officerClient.request('/officer/queue/bkg-nsk-014/call', {
        method: 'POST',
        body: { expectedVersion: 1 },
      }),
    ]);
    assert.deepEqual([c1.status, c2.status].sort(), [200, 409]);

    // 2. Farmer cannot postpone once Called
    const postponeCalled = await ashaClient.request('/bookings/bkg-nsk-014/postpone', {
      method: 'POST',
      body: { targetSlotId: 'slot-nsk-tomorrow-1' },
    });
    assert.equal(postponeCalled.status, 409);

    // 3. Initiate procurement (Called v2 -> In Progress v3)
    const startRes = await officerClient.request('/officer/queue/bkg-nsk-014/start', {
      method: 'POST',
      body: { expectedVersion: 2 },
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.data.entry.state, 'In Progress');

    // In Progress cannot be skipped
    const skipInProg = await officerClient.request('/officer/queue/bkg-nsk-014/skip', {
      method: 'POST',
      body: { expectedVersion: 3, reason: 'Farmer absent after call' },
    });
    assert.equal(skipInProg.status, 409);

    // 4. Complete procurement atomically creates Procurement + Pending Payment
    const completeRes = await officerClient.request('/officer/queue/bkg-nsk-014/complete', {
      method: 'POST',
      body: {
        expectedVersion: 3,
        commodity: 'Onion',
        quantityQtl: 21.4,
        qualityGrade: 'Grade A',
        moisturePct: 11.2,
        notes: 'Clean lot',
      },
    });
    assert.equal(completeRes.status, 201);
    const { procurement, payment } = completeRes.body.data;
    assert.equal(payment.status, 'Pending');
    assert.equal(payment.procurementId, procurement.id);

    // 5. Admin verifies Pending -> Paid
    const verifyRes = await adminClient.request(`/admin/payments/${payment.id}/verify`, {
      method: 'POST',
      body: { expectedVersion: 1, evidenceRef: 'UTR-HDFC202612040001' },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.payment.status, 'Paid');

    // Identical replay is idempotent (200)
    const idempotentVerify = await adminClient.request(`/admin/payments/${payment.id}/verify`, {
      method: 'POST',
      body: { expectedVersion: 1, evidenceRef: 'UTR-HDFC202612040001' },
    });
    assert.equal(idempotentVerify.status, 200);
    assert.equal(idempotentVerify.body.data.payment.version, 2);

    // Conflicting update on Paid record rejected (409)
    const conflictVerify = await adminClient.request(`/admin/payments/${payment.id}/verify`, {
      method: 'POST',
      body: { expectedVersion: 2, evidenceRef: 'UTR-DIFFERENT-9999' },
    });
    assert.equal(conflictVerify.status, 409);

    // Farmer sees Paid status in own bookings
    const farmerView = await ashaClient.request('/bookings/bkg-nsk-014');
    assert.equal(farmerView.status, 200);
    assert.equal(farmerView.body.data.payment.status, 'Paid');
    assert.equal(farmerView.body.data.payment.evidenceRef, 'UTR-HDFC202612040001');

    // Audit trail captures actions
    const auditRes = await adminClient.request('/admin/audit-events?category=Payment');
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.body.data.auditEvents.some((e) => e.targetId === procurement.recordNumber));

    // 6. Outbox worker drains telemetry and reconciliation jobs
    const processedCount = await drainOutboxOnce();
    assert.ok(processedCount >= 3);
    assert.ok(_getTestTelemetrySink().some((e) => e.event === 'payment_status_updated'));

    // Unsupported outbox job quarantines after maxAttempts
    await outboxRepository.enqueue(
      { tenantId: 'nashik-fpo' },
      { eventId: 'bad-job-1', type: 'UNKNOWN_JOB', payload: {}, maxAttempts: 1 }
    );
    await drainOutboxOnce();
    const quarantined = await outboxRepository.findQuarantined({ tenantId: 'nashik-fpo' });
    assert.equal(quarantined.length, 1);
  } finally {
    await srv.close();
  }
});

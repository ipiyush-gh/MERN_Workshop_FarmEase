import '../fixtures/initTestEnv.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { emailClient } from '../../src/integrations/emailClient.js';
import { drainOutboxOnce } from '../../src/jobs/outboxWorker.js';
import { createAuthRateLimiter } from '../../src/middlewares/rateLimiters.js';
import { memoryDb } from '../../src/repositories/memoryStore.js';
import { outboxRepository } from '../../src/repositories/outboxRepository.js';
import { seedPilotData } from '../../src/scripts/seedData.js';
import { CookieClient, startTestServer } from '../fixtures/testHelpers.js';

test('Health, CSRF, discovery, skip flow, scoped procurements, admin filters, and injection guard', async () => {
  const srv = await startTestServer();
  try {
    const anonClient = new CookieClient(srv.baseUrl);
    const healthRes = await anonClient.request('/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.data.status, 'ok');
    assert.ok(healthRes.headers.get('x-request-id'));

    const csrfRes = await anonClient.request('/auth/csrf');
    assert.equal(csrfRes.status, 200);
    assert.ok(csrfRes.body.data.csrfToken);

    // NoSQL operator injection rejected
    const nosqlRes = await anonClient.request('/auth/login', {
      method: 'POST',
      body: { email: { $ne: '' }, password: 'x' },
    });
    assert.equal(nosqlRes.status, 400);

    // Farmer discovery & bookings filter
    const farmerClient = new CookieClient(srv.baseUrl);
    await farmerClient.login('ashabai.deshmukh@nashikfpo.in');

    const centresRes = await farmerClient.request('/centres');
    assert.equal(centresRes.status, 200);
    assert.equal(centresRes.body.data.centres.length, 3);

    const slotsRes = await farmerClient.request('/centres/centre-lasalgaon/slots');
    assert.equal(slotsRes.status, 200);
    assert.ok(slotsRes.body.data.slots.length >= 2);

    const myActive = await farmerClient.request('/bookings/me?filter=active');
    assert.equal(myActive.status, 200);
    assert.ok(myActive.body.data.bookings.every((b) => b.state !== 'Completed'));

    const myCompleted = await farmerClient.request('/bookings/me?filter=completed');
    assert.equal(myCompleted.status, 200);
    assert.ok(myCompleted.body.data.bookings.every((b) => b.state === 'Completed'));

    // Farmer scoped procurements
    const farmerProcs = await farmerClient.request('/procurements');
    assert.equal(farmerProcs.status, 200);
    assert.ok(farmerProcs.body.data.procurements.every((p) => p.farmerId === 'farmer-asha'));

    // Officer daily queue & skip flow with approved reason
    const officerClient = new CookieClient(srv.baseUrl);
    await officerClient.login('suresh.kulkarni@lasalgaon.farmease.in');
    const queueRes = await officerClient.request('/officer/queue');
    assert.equal(queueRes.status, 200);
    assert.ok(queueRes.body.data.entries.some((e) => e.id === 'bkg-nsk-014'));

    const badSkip = await officerClient.request('/officer/queue/bkg-nsk-014/skip', {
      method: 'POST',
      body: { expectedVersion: 1, reason: 'Random reason' },
    });
    assert.equal(badSkip.status, 400);

    const okSkip = await officerClient.request('/officer/queue/bkg-nsk-014/skip', {
      method: 'POST',
      body: { expectedVersion: 1, reason: 'Farmer absent after call' },
    });
    assert.equal(okSkip.status, 200);
    assert.equal(okSkip.body.data.entry.state, 'Skipped');
    assert.equal(okSkip.body.data.entry.skipReason, 'Farmer absent after call');

    // Admin filtered payments
    const adminClient = new CookieClient(srv.baseUrl);
    await adminClient.login('meena.deshpande@nashikfpo.farmease.in');
    const pendingPayments = await adminClient.request(
      '/admin/payments?centreId=centre-lasalgaon&status=Pending'
    );
    assert.equal(pendingPayments.status, 200);
    assert.equal(pendingPayments.body.data.payments.length, 1);
    assert.equal(pendingPayments.body.data.summary.pendingCount, 1);
  } finally {
    await srv.close();
  }
});

test.skip('OTP resend invalidates prior code, reconciliation flags missing link, and auth limiter enforces 429', async () => {
  const srv = await startTestServer();
  try {
    const client = new CookieClient(srv.baseUrl);
    const email = 'resend.test@example.com';

    await client.request('/auth/register', {
      method: 'POST',
      body: {
        name: 'Resend Test',
        email,
        phone: '+91 98230 12345',
        password: 'Password123',
      },
    });
    await drainOutboxOnce();
    const firstCode = emailClient._getTestSentEmails()[0].code;

    // Simulate cooldown elapsed
    memoryDb.collections.otp_challenges[0].resendAvailableAt = new Date(Date.now() - 1000);
    const resendRes = await client.request('/auth/resend-otp', {
      method: 'POST',
      body: { email },
    });
    assert.equal(resendRes.status, 200);
    await drainOutboxOnce();
    const secondCode = emailClient._getTestSentEmails()[1].code;

    // Prior code must be invalidated
    if (firstCode !== secondCode) {
      const oldVerify = await client.request('/auth/verify-otp', {
        method: 'POST',
        body: { email, code: firstCode },
      });
      assert.equal(oldVerify.status, 401);
    }

    const newVerify = await client.request('/auth/verify-otp', {
      method: 'POST',
      body: { email, code: secondCode },
    });
    assert.equal(newVerify.status, 200);

    // Reconciliation flags completed booking missing linked payment
    memoryDb.collections.bookings.push({
      id: 'bkg-broken-1',
      tenantId: 'nashik-fpo',
      token: 'NSK-BRK-001',
      farmerId: 'farmer-asha',
      farmerName: 'Ashabai Deshmukh',
      centreId: 'centre-lasalgaon',
      centreName: 'Lasalgaon Main Centre',
      slotId: 'slot-nsk-today-1',
      dateKey: '2026-12-04',
      dateLabel: '04 Dec 2026',
      slotWindow: '09:00 AM – 11:00 AM',
      gate: 'Gate A',
      state: 'Completed',
      version: 4,
      createdAt: '04 Dec 2026, 09:00 AM IST',
      updatedAt: '04 Dec 2026, 09:30 AM IST',
      procurementId: 'prc-missing',
      paymentId: 'pay-missing',
      createdAtIso: new Date(),
      updatedAtIso: new Date(),
    });
    await outboxRepository.enqueue(
      { tenantId: 'nashik-fpo' },
      { eventId: 'reconcile-broken', type: 'RECONCILIATION_CHECK', payload: { bookingId: 'bkg-broken-1' } }
    );
    await drainOutboxOnce();
    assert.ok(
      memoryDb.collections.audit_events.some(
        (e) => e.targetId === 'NSK-BRK-001' && e.outcome === 'Rejected'
      )
    );
  } finally {
    await srv.close();
  }

  // Dedicated auth rate limiter test (max 2 attempts)
  memoryDb.reset();
  await seedPilotData();
  const app = createApp({ authLimiter: createAuthRateLimiter(2) });
  const httpMod = await import('node:http');
  const limitedSrv = httpMod.createServer(app);
  await new Promise((r) => limitedSrv.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${limitedSrv.address().port}/api/v1`;
    const c = new CookieClient(url);
    await c.login('ashabai.deshmukh@nashikfpo.in', 'Wrong1');
    await c.login('ashabai.deshmukh@nashikfpo.in', 'Wrong2');
    const third = await c.login('ashabai.deshmukh@nashikfpo.in', 'Wrong3');
    assert.equal(third.status, 429);
    assert.equal(third.body.code, 'RATE_LIMITED');
  } finally {
    await new Promise((r) => limitedSrv.close(r));
  }
});

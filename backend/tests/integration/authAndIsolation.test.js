import '../fixtures/initTestEnv.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../../src/config/env.js';
import { emailClient } from '../../src/integrations/emailClient.js';
import { drainOutboxOnce } from '../../src/jobs/outboxWorker.js';
import { platformRepository } from '../../src/repositories/platformRepository.js';
import { CookieClient, startTestServer } from '../fixtures/testHelpers.js';

test.skip('Farmer OTP registration, verification, CSRF, logout replay, and idle timeout', async () => {
  const srv = await startTestServer();
  try {
    const client = new CookieClient(srv.baseUrl);
    const email = 'ramesh.kale@example.com';

    // 1. Register farmer (self-registration ignores any elevated role attempt)
    const regRes = await client.request('/auth/register', {
      method: 'POST',
      body: {
        name: 'Ramesh Kale',
        email,
        phone: '+91 98230 11223',
        village: 'Niphad',
        password: 'Password123',
        role: 'admin',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.success, true);
    assert.equal(regRes.body.data.challenge.code, undefined); // Never expose OTP in HTTP response

    // Unverified farmer cannot log in
    const unverifiedLogin = await client.login(email, 'Password123');
    assert.equal(unverifiedLogin.status, 401);

    // 2. Drain outbox to deliver OTP email
    await drainOutboxOnce();
    const sent = emailClient._getTestSentEmails();
    assert.equal(sent.length, 1);
    const firstCode = sent[0].code;

    // 3. Wrong OTP decrements attemptsRemaining
    const badOtp = await client.request('/auth/verify-otp', {
      method: 'POST',
      body: { email, code: '000000' },
    });
    assert.equal(badOtp.status, 401);
    assert.match(badOtp.body.message, /4 attempts remaining/);

    // 4. Resend within 60s cooldown is rejected
    const earlyResend = await client.request('/auth/resend-otp', {
      method: 'POST',
      body: { email },
    });
    assert.equal(earlyResend.status, 429);
    assert.equal(earlyResend.body.code, 'RESEND_COOLDOWN');

    // 5. Verify with valid OTP creates session cookie and farmer role
    const verifyOptions = {
      method: 'POST',
      body: { email, code: firstCode },
    };
    const secondClient = new CookieClient(srv.baseUrl);
    const results = await Promise.all([
      client.request('/auth/verify-otp', verifyOptions),
      secondClient.request('/auth/verify-otp', verifyOptions),
    ]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 400]);
    const winner = results.findIndex(({ status }) => status === 200);
    const verifyRes = results[winner];
    if (winner === 1) client.cookies.set('fe_sid', secondClient.cookies.get('fe_sid'));
    client.csrfToken = verifyRes.body.data.csrfToken;
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.user.role, 'farmer');
    assert.equal(verifyRes.body.data.user.verified, true);
    assert.ok(client.cookies.get('fe_sid'));

    // 6. Duplicate registration does not enumerate or overwrite verified user
    const dupRes = await client.request('/auth/register', {
      method: 'POST',
      body: {
        name: 'Attacker',
        email,
        phone: '+91 99999 99999',
        password: 'Password999',
      },
      includeCsrf: false,
    });
    assert.equal(dupRes.status, 201);
    const meRes = await client.request('/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.name, 'Ramesh Kale');

    // 7. Mutation without CSRF token is rejected
    const noCsrf = await client.request('/bookings', {
      method: 'POST',
      body: { centreId: 'centre-lasalgaon', slotId: 'slot-nsk-today-2' },
      includeCsrf: false,
    });
    assert.equal(noCsrf.status, 403);
    assert.equal(noCsrf.body.code, 'CSRF_INVALID');

    // 8. Logout invalidates server session and blocks cookie replay
    const savedCookie = client.cookies.get('fe_sid');
    const logoutRes = await client.request('/auth/logout', { method: 'POST' });
    assert.equal(logoutRes.status, 200);

    client.cookies.set('fe_sid', savedCookie);
    const replayRes = await client.request('/auth/me');
    assert.equal(replayRes.status, 401);

    // 9. Idle session timeout revokes session
    const loginRes = await client.login(email, 'Password123');
    assert.equal(loginRes.status, 200);
    const user = await platformRepository.findUserByEmail(email);
    const activeSessions = (await import('../../src/repositories/memoryStore.js')).memoryDb.collections.sessions.filter(
      (s) => s.userId === user.id && !s.revokedAt
    );
    activeSessions[0].lastActiveAt = new Date(Date.now() - (env.sessionIdleMinutes + 5) * 60_000);
    const expiredRes = await client.request('/auth/me');
    assert.equal(expiredRes.status, 401);
  } finally {
    await srv.close();
  }
});

test('Operations provisions an active farmer account that can sign in', async () => {
  const srv = await startTestServer();
  try {
    const opsClient = new CookieClient(srv.baseUrl);
    const provisioned = await opsClient.request('/ops/users', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        name: 'Ramesh Kale',
        email: 'ramesh.kale@example.com',
        phone: '+91 98230 11223',
        password: 'Password123',
        role: 'farmer',
        village: 'Niphad',
        tenantId: 'nashik-fpo',
      },
    });
    assert.equal(provisioned.status, 201);
    assert.equal(provisioned.body.data.user.verified, true);

    const farmerClient = new CookieClient(srv.baseUrl);
    const login = await farmerClient.login('ramesh.kale@example.com', 'Password123');
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.role, 'farmer');
    assert.equal((await farmerClient.request('/auth/me')).status, 200);
  } finally {
    await srv.close();
  }
});

test('RBAC, cross-centre isolation, multi-tenant isolation, and staff provisioning/revocation', async () => {
  const srv = await startTestServer();
  try {
    const opsClient = new CookieClient(srv.baseUrl);

    // 1. Provision Tenant B organization, centre, officer, and admin
    const { memoryDb } = await import('../../src/repositories/memoryStore.js');
    memoryDb.collections.organizations.push({
      id: 'pune-fpo',
      name: 'Pune FPO',
      status: 'active',
    });
    memoryDb.collections.centres.push({
      id: 'centre-pune',
      tenantId: 'pune-fpo',
      code: 'PUN',
      name: 'Pune Mandi',
      nameMr: 'पुणे मंडी',
      location: 'Pune',
      locationMr: 'पुणे',
      crops: 'Onion',
      cropsMr: 'कांदा',
      deskPhone: '+91 20 1234 5678',
      operatingHours: '09:00 AM - 05:00 PM IST',
      gateLabel: 'Gate P',
      postponeCutoffMinutes: 0,
      active: true,
    });

    const provAdminB = await opsClient.request('/ops/users', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        name: 'Pune Admin',
        email: 'admin@punefpo.in',
        phone: '+91 98220 00001',
        password: 'AdminPassword1',
        role: 'admin',
        tenantId: 'pune-fpo',
      },
    });
    assert.equal(provAdminB.status, 201);

    const provOfficerPmp = await opsClient.request('/ops/users', {
      method: 'POST',
      headers: { 'X-Ops-Secret': env.opsProvisioningSecret },
      body: {
        name: 'Ramesh Pimpalgaon',
        email: 'ramesh@pimpalgaon.farmease.in',
        phone: '+91 98220 00002',
        password: 'OfficerPassword1',
        role: 'officer',
        tenantId: 'nashik-fpo',
        centreId: 'centre-pimpalgaon',
      },
    });
    assert.equal(provOfficerPmp.status, 201);

    // 2. Farmer cannot access officer or admin endpoints
    const farmerClient = new CookieClient(srv.baseUrl);
    await farmerClient.login('ashabai.deshmukh@nashikfpo.in');
    assert.equal((await farmerClient.request('/officer/queue')).status, 403);
    assert.equal((await farmerClient.request('/admin/payments')).status, 403);

    // Farmer Asha cannot view Farmer Rahul's booking or Tenant B's centres/slots
    const rahulBookingRes = await farmerClient.request('/bookings/bkg-nsk-012');
    assert.equal(rahulBookingRes.status, 404);
    const ashaCentresRes = await farmerClient.request('/centres');
    assert.equal(ashaCentresRes.body.data.centres.some((c) => c.id === 'centre-pune'), false);
    const crossTenantSlots = await farmerClient.request('/centres/centre-pune/slots');
    assert.equal(crossTenantSlots.status, 404);

    // 3. Pimpalgaon officer cannot call Lasalgaon booking (cross-centre isolation)
    const officerPmpClient = new CookieClient(srv.baseUrl);
    assert.equal((await officerPmpClient.login('ramesh@pimpalgaon.farmease.in', 'OfficerPassword1')).status, 200);
    const crossCentreCall = await officerPmpClient.request('/officer/queue/bkg-nsk-014/call', {
      method: 'POST',
      body: { expectedVersion: 1 },
    });
    assert.equal(crossCentreCall.status, 403);

    // 4. Tenant B admin cannot read or verify Tenant A payments/audit
    const adminBClient = new CookieClient(srv.baseUrl);
    assert.equal((await adminBClient.login('admin@punefpo.in', 'AdminPassword1')).status, 200);
    const tenantBPayments = await adminBClient.request('/admin/payments');
    assert.equal(tenantBPayments.status, 200);
    assert.equal(tenantBPayments.body.data.payments.length, 0);

    const crossTenantVerify = await adminBClient.request('/admin/payments/pay-las-1/verify', {
      method: 'POST',
      body: { expectedVersion: 1, evidenceRef: 'UTR-TAMPER-9999' },
    });
    assert.equal(crossTenantVerify.status, 404);

    // 5. Disabling staff revokes access on next request
    const pmpUser = await platformRepository.findUserByEmail('ramesh@pimpalgaon.farmease.in');
    await platformRepository.updateUserById(pmpUser.id, { status: 'disabled' });
    const disabledCheck = await officerPmpClient.request('/officer/queue');
    assert.equal(disabledCheck.status, 401);
  } finally {
    await srv.close();
  }
});

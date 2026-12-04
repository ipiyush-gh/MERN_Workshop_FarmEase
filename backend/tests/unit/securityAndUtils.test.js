import assert from 'node:assert/strict';
import test from 'node:test';
import { assertLinkedTenantMatch, assertTenantContext } from '../../src/repositories/tenantGuard.js';
import {
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  timingSafeEqualHex,
  verifyPassword,
} from '../../src/utils/crypto.js';
import { formatShortOfficerName, getDateKeyIST } from '../../src/utils/istTime.js';
import { assertNoUnsafeKeys } from '../../src/utils/sanitize.js';
import { validateVerifyPayment } from '../../src/validators/adminValidator.js';
import { validateRegister } from '../../src/validators/authValidator.js';
import { validateCompleteProcurement, validateSkipQueue } from '../../src/validators/queueValidator.js';

test('scrypt password hashing verifies matching password and rejects wrong password', async () => {
  const hash = await hashPassword('FarmerPass123');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('FarmerPass123', hash), true);
  assert.equal(await verifyPassword('WrongPass123', hash), false);
  assert.equal(await verifyPassword('FarmerPass123', 'invalid-hash'), false);
});

test('OTP generation and HMAC verification are deterministic and 6 digits', () => {
  const code = generateOtpCode();
  assert.match(code, /^\d{6}$/);

  const h1 = hashOtpCode('Farmer@Example.com', code);
  const h2 = hashOtpCode('farmer@example.com', code);
  assert.equal(timingSafeEqualHex(h1, h2), true);
  assert.equal(timingSafeEqualHex(h1, hashOtpCode('farmer@example.com', '000000')), false);
});

test('assertNoUnsafeKeys rejects MongoDB operator and dotted keys', () => {
  assert.doesNotThrow(() => assertNoUnsafeKeys({ email: 'a@b.com', nested: { ok: 1 } }));
  assert.throws(() => assertNoUnsafeKeys({ $where: '1==1' }), /Invalid input key/);
  assert.throws(() => assertNoUnsafeKeys({ user: { 'role.admin': true } }), /Invalid input key/);
});

test('tenantGuard fails closed on missing or mismatched tenantId', () => {
  assert.throws(() => assertTenantContext(null), /Missing trusted tenant context/);
  assert.throws(() => assertTenantContext({ tenantId: '   ' }), /Missing trusted tenant context/);
  assert.equal(assertTenantContext({ tenantId: 'nashik-fpo' }), 'nashik-fpo');
  assert.throws(
    () =>
      assertLinkedTenantMatch(
        { tenantId: 'tenant-a' },
        { id: '1', tenantId: 'tenant-a' },
        { id: '2', tenantId: 'tenant-b' }
      ),
    /Cross-tenant/
  );
});

test('validators enforce required fields and business constraints', () => {
  assert.throws(
    () => validateRegister({ body: { name: 'A', email: 'bad', phone: '123', password: 'weak' } }),
    /Validation failed/
  );
  assert.throws(
    () =>
      validateSkipQueue({
        params: { bookingId: 'bkg-1' },
        body: { expectedVersion: 1, reason: 'Unapproved custom reason' },
      }),
    /Validation failed/
  );
  assert.throws(
    () =>
      validateCompleteProcurement({
        params: { bookingId: 'bkg-1' },
        body: { expectedVersion: 1, commodity: 'Onion', quantityQtl: -5, qualityGrade: 'Grade A' },
      }),
    /Validation failed/
  );
  assert.throws(
    () =>
      validateVerifyPayment({
        params: { paymentId: 'pay-1' },
        body: { expectedVersion: 1, evidenceRef: 'ab' },
      }),
    /Validation failed/
  );
});

test('IST helpers format date key and short officer name consistently', () => {
  assert.match(getDateKeyIST(new Date('2026-12-03T18:35:00Z')), /^2026-12-04$/);
  assert.equal(formatShortOfficerName('Suresh Kulkarni'), 'Officer Suresh K.');
});

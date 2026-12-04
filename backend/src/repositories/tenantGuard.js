import { AppError } from '../utils/AppError.js';

/**
 * Mandatory Tenant Isolation Boundary (Architecture §04).
 * No tenant repository method may execute without a trusted tenantId.
 */
export function assertTenantContext(ctx) {
  if (!ctx || typeof ctx.tenantId !== 'string' || !ctx.tenantId.trim()) {
    throw AppError.forbidden('Missing trusted tenant context.', 'TENANT_CONTEXT_REQUIRED');
  }
  return ctx.tenantId.trim();
}

export function assertLinkedTenantMatch(ctx, ...docs) {
  const tenantId = assertTenantContext(ctx);
  for (const doc of docs) {
    if (!doc || doc.tenantId !== tenantId) {
      throw AppError.forbidden('Cross-tenant resource reference rejected.', 'TENANT_ISOLATION_VIOLATION');
    }
  }
}

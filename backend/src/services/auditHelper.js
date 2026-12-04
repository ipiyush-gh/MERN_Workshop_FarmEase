import { generateId } from '../utils/crypto.js';
import { formatNowIST } from '../utils/istTime.js';

export function buildAuditEvent({
  tenantId,
  actorId,
  actorName,
  actorRole,
  centreId,
  action,
  category,
  targetId,
  previousState,
  newState,
  reasonOrRef,
  requestId,
  outcome = 'Success',
}) {
  return {
    id: generateId('aud'),
    tenantId,
    actorId,
    actorName,
    actorRole,
    ...(centreId ? { centreId } : {}),
    action,
    category,
    targetId,
    ...(previousState ? { previousState } : {}),
    ...(newState ? { newState } : {}),
    ...(reasonOrRef ? { reasonOrRef } : {}),
    timestamp: formatNowIST(),
    timestampIso: new Date(),
    requestId: requestId || 'req-system',
    outcome,
  };
}

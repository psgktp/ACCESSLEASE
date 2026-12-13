import { PROTECTED_RESOURCE_KEYS } from '../services/protectedResourceService.js';

export function getDeniedTestConfig({ effectiveState, resourceKey }) {
  if (!PROTECTED_RESOURCE_KEYS.includes(resourceKey) ||
      !['EXPIRED', 'EXHAUSTED', 'REVOKED'].includes(effectiveState)) return null;
  return { targetResourceKey: resourceKey, label: 'Verify Lease Denial (0 quota)' };
}

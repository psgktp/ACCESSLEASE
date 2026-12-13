/**
 * Determine the safe denial-test configuration for ProtectedWorkspacePage.
 * Returns null when the lease is ACTIVE and already permits UPDATE,
 * preventing accidental configuration mutation or unexpected quota spend.
 */
export function getDeniedTestConfig({ isActive, hasUpdate, resourceKey, isSupportedResource }) {
  if (isActive && hasUpdate) {
    return null;
  }

  if (!isActive) {
    return {
      mode: 'read',
      targetResourceKey: isSupportedResource ? resourceKey : 'app-config',
      label: 'Test Denied Request on Inactive Lease',
    };
  }

  return {
    mode: 'update',
    targetResourceKey: 'app-config',
    label:
      resourceKey === 'app-config'
        ? 'Test Denied UPDATE (403 PERMISSION_DENIED)'
        : 'Test Cross-Resource / UPDATE Denial',
  };
}

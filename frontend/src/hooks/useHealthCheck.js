import { useEffect, useState, useCallback } from 'react';
import { fetchHealthStatus } from '../services/healthService.js';

export function useHealthCheck() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchHealthStatus();
      setHealth(response.data);
    } catch (err) {
      setError(err.message || 'Unable to reach backend health endpoint');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { health, loading, error, refresh };
}

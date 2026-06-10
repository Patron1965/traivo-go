import { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../lib/query-client';
import { useAuth } from '../context/AuthContext';

type OptimizationStatus = 'idle' | 'submitting' | 'completed' | 'failed';

interface OptimizationState {
  status: OptimizationStatus;
  progress: number;
  error: string | null;
}

export function useRouteOptimization() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [state, setState] = useState<OptimizationState>({
    status: 'idle', progress: 0, error: null,
  });

  const submitOptimization = useCallback(async (params: { coords: string }) => {
    if (!params.coords) {
      setState({ status: 'failed', progress: 0, error: 'Inga koordinater att optimera' });
      return;
    }
    setState({ status: 'submitting', progress: 0, error: null });
    try {
      const result = await apiRequest(
        'GET',
        `/api/mobile/route-optimized?coords=${encodeURIComponent(params.coords)}`,
        undefined,
        token,
      );
      queryClient.setQueryData(['/api/mobile/route', params.coords], result);
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/my-orders'] });
      setState({ status: 'completed', progress: 100, error: null });
    } catch (err: any) {
      setState({ status: 'failed', progress: 0, error: err.message || 'Optimering misslyckades' });
    }
  }, [token, queryClient]);

  const reset = useCallback(() => {
    setState({ status: 'idle', progress: 0, error: null });
  }, []);

  return {
    ...state,
    submitOptimization,
    reset,
    isOptimizing: state.status === 'submitting',
  };
}

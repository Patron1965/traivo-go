import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

type JobStatus = 'idle' | 'submitting' | 'polling' | 'completed' | 'failed';

interface OptimizationJobPayload {
  stops: Array<{ id: string; lat: number; lng: number; timeWindow?: [string, string]; duration?: number; requiredSkills?: string[] }>;
  vehicles: Array<{ id: string; driverId: string; capacity: number; skills: string[]; homeLat: number; homeLng: number }>;
}

export function useRouteOptimization() {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus>('idle');
  const queryClient = useQueryClient();

  const submitMutation = useMutation({
    mutationFn: async (payload: OptimizationJobPayload) => {
      const res = await fetch('/api/optimization/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to submit optimization job');
      return res.json();
    },
    onMutate: () => setStatus('submitting'),
    onSuccess: (data) => {
      setJobId(data.jobId);
      setStatus('polling');
    },
    onError: () => setStatus('failed'),
  });

  const { data: jobStatusData } = useQuery({
    queryKey: ['optimizationJob', jobId],
    queryFn: async () => {
      const res = await fetch(`/api/optimization/jobs/${jobId}/status`);
      if (!res.ok) throw new Error('Failed to fetch job status');
      return res.json();
    },
    enabled: !!jobId && status === 'polling',
    refetchInterval: (data) => {
      if (data?.status === 'completed' || data?.status === 'failed') return false;
      return 3000;
    },
    onSuccess: (data) => {
      if (data.status === 'completed') setStatus('completed');
      if (data.status === 'failed') setStatus('failed');
    },
  });

  const { data: result } = useQuery({
    queryKey: ['optimizationResult', jobId],
    queryFn: async () => {
      const res = await fetch(`/api/optimization/jobs/${jobId}/result`);
      if (!res.ok) throw new Error('Failed to fetch result');
      return res.json();
    },
    enabled: !!jobId && status === 'completed',
  });

  const reset = useCallback(() => {
    setJobId(null);
    setStatus('idle');
    queryClient.removeQueries({ queryKey: ['optimizationJob'] });
    queryClient.removeQueries({ queryKey: ['optimizationResult'] });
  }, [queryClient]);

  return {
    submitJob: submitMutation.mutate,
    status,
    jobId,
    jobStatusData,
    result,
    reset,
    isLoading: status === 'submitting' || status === 'polling',
  };
}

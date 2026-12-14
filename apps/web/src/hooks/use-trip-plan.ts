import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { deleteScheduleItem, fetchTripPlan } from '@/api/trips-api';

export const tripPlanQueryKey = (tripId: string) => ['trip-plan', tripId] as const;

// 여행 일정·예산 서버 상태 관리 (조회 + 삭제 뮤테이션 + 캐시 무효화)
export function useTripPlan(tripId: string) {
  const queryClient = useQueryClient();

  const planQuery = useQuery({
    queryKey: tripPlanQueryKey(tripId),
    queryFn: () => fetchTripPlan(tripId),
    enabled: Boolean(tripId),
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => deleteScheduleItem(tripId, itemId),
    onSuccess(updatedPlan) {
      queryClient.setQueryData(tripPlanQueryKey(tripId), updatedPlan);
    },
  });

  const invalidatePlan = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: tripPlanQueryKey(tripId) });
  }, [queryClient, tripId]);

  const errorMessage =
    (planQuery.error instanceof Error ? planQuery.error.message : null) ??
    (deleteMutation.error instanceof Error ? deleteMutation.error.message : null);

  return {
    plan: planQuery.data ?? null,
    isLoading: planQuery.isFetching,
    error: errorMessage,
    deletingId: deleteMutation.isPending ? (deleteMutation.variables ?? null) : null,
    refresh: () => void planQuery.refetch(),
    deleteItem: (itemId: string) => deleteMutation.mutate(itemId),
    invalidatePlan,
  };
}

import { apiClient } from './client';

import type { TripPlanSummary } from '@tripmate/shared';

export async function fetchTripPlan(tripId: string): Promise<TripPlanSummary> {
  const { data } = await apiClient.get<TripPlanSummary>(`/trips/${encodeURIComponent(tripId)}`);
  return data;
}

export async function deleteScheduleItem(tripId: string, itemId: string): Promise<TripPlanSummary> {
  const { data } = await apiClient.delete<TripPlanSummary>(
    `/trips/${encodeURIComponent(tripId)}/items/${encodeURIComponent(itemId)}`,
  );
  return data;
}

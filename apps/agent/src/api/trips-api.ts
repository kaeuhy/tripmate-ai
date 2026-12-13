import { tripApiClient } from './client.ts';

import type { CreateScheduleItemInput, ScheduleItem, TripPlanSummary } from '@tripmate/shared';

// 여행 도메인 REST API 엔드포인트 함수 모음 (전송·에러 정규화는 client.ts가 담당)
export async function getTripPlan(tripId: string): Promise<TripPlanSummary> {
  const { data } = await tripApiClient.get<TripPlanSummary>(`/trips/${encodeURIComponent(tripId)}`);
  return data;
}

export async function setTripBudget(
  tripId: string,
  destination: string,
  budgetKrw: number,
): Promise<TripPlanSummary> {
  const { data } = await tripApiClient.put<TripPlanSummary>(
    `/trips/${encodeURIComponent(tripId)}/budget`,
    { destination, budgetKrw },
  );
  return data;
}

export async function addScheduleItem(
  tripId: string,
  item: CreateScheduleItemInput,
): Promise<{ plan: TripPlanSummary; addedItem: ScheduleItem }> {
  const { data } = await tripApiClient.post<{ plan: TripPlanSummary; addedItem: ScheduleItem }>(
    `/trips/${encodeURIComponent(tripId)}/items`,
    item,
  );
  return data;
}

export async function removeScheduleItem(tripId: string, itemId: string): Promise<TripPlanSummary> {
  const { data } = await tripApiClient.delete<TripPlanSummary>(
    `/trips/${encodeURIComponent(tripId)}/items/${encodeURIComponent(itemId)}`,
  );
  return data;
}

import type { TripPlanSummary } from '@tripmate/shared';

// 개발 시 Vite 프록시(/api -> :3000), 배포 시 Nginx(/api -> api 컨테이너)로 동일하게 동작
export async function fetchTripPlan(tripId: string): Promise<TripPlanSummary> {
  const response = await fetch(`/api/trips/${encodeURIComponent(tripId)}`);
  if (!response.ok) {
    throw new Error(`일정 조회 실패 (HTTP ${response.status})`);
  }
  return (await response.json()) as TripPlanSummary;
}

export async function deleteScheduleItem(tripId: string, itemId: string): Promise<TripPlanSummary> {
  const response = await fetch(
    `/api/trips/${encodeURIComponent(tripId)}/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok) {
    throw new Error(`일정 삭제 실패 (HTTP ${response.status})`);
  }
  return (await response.json()) as TripPlanSummary;
}

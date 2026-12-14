import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import type { ClassValue } from 'clsx';

import type { TimeSlot } from '@tripmate/shared';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatKrw(amount: number): string {
  return `${amount.toLocaleString('ko-KR')}원`;
}

export const TIME_SLOT_LABELS: Record<TimeSlot, string> = {
  morning: '오전',
  lunch: '점심',
  afternoon: '오후',
  dinner: '저녁',
  evening: '밤',
};

export const TOOL_LABELS: Record<string, string> = {
  search_places: '장소 카탈로그 검색',
  get_trip_plan: '현재 여행 일정 조회',
  set_trip_budget: '목적지 · 예산 저장',
  add_schedule_item: '일정 항목 추가',
  remove_schedule_item: '일정 항목 삭제',
  approve_pending_item: '예산 초과 일정 승인 반영',
  reject_pending_item: '예산 초과 일정 취소',
  activate_skill: '일정표 작성 가이드 로드',
  write: 'itinerary.md 파일 작성',
};

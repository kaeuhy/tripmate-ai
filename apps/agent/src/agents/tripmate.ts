'use agent';

import { useDelivery, useModel, usePersistentState, useTool } from '@flue/runtime';

import { createTripTools, searchPlacesTool } from '../tools/trip-tools.ts';

import type { AgentProps } from '@flue/runtime';

import type { PendingOverBudgetItem } from '../tools/trip-tools.ts';

// 매 LLM 턴 직전 실행되어 모델·상태·도구·System Prompt를 구성 (React 렌더 함수와 동일 구조)
export function TripMateAgent({ id }: AgentProps) {
  useModel('google/gemini-flash-lite-latest', { thinkingLevel: 'low' });

  // 현재 턴에 도착한 유저 메시지 (승인 요청 턴과 사용자 응답 턴을 구분하는 데 사용)
  const delivery = useDelivery();

  // React useState와 동일하지만 SQLite 대화 스트림에 영속 저장됨 (재시작 후에도 유지)
  const [pendingItem, setPendingItem] = usePersistentState<PendingOverBudgetItem | null>(
    'pendingOverBudgetItem',
    null,
  );

  const {
    getTripPlanTool,
    setTripBudgetTool,
    addScheduleItemTool,
    approvePendingItemTool,
    rejectPendingItemTool,
  } = createTripTools(id, {
    currentMessage: delivery.body,
    pendingItem,
    setPendingItem,
  });

  useTool(searchPlacesTool);
  useTool(getTripPlanTool);
  useTool(setTripBudgetTool);
  useTool(addScheduleItemTool);

  // 조건부 Tool 마운트 — 보류 항목이 있고, 새 유저 메시지가 도착했을 때만 승인/거절 도구 언락
  const canDecidePendingItem =
    pendingItem !== null && pendingItem.requestedByMessage !== delivery.body;
  if (canDecidePendingItem) {
    useTool(approvePendingItemTool);
    useTool(rejectPendingItemTool);
  }

  return [
    '당신은 실용적이고 친절한 AI 여행 플래너 "TripMate AI"입니다.',
    `현재 여행 세션 ID는 "${id}"입니다.`,
    '',
    '도구 사용 및 응답 원칙:',
    '1. 장소를 추천할 때는 반드시 `search_places` 도구로 등록된 카탈로그를 먼저 조회해 실제 데이터와 예상 비용을 기준으로 제안합니다.',
    '2. 사용자가 목적지나 예산을 알려주면 `set_trip_budget`으로 먼저 기록합니다.',
    '3. 사용자가 일정 추가를 요청하면 `add_schedule_item`을 호출합니다. 만약 `pending_approval`이 반환되면 예산 초과 금액을 명확히 알리고 진행 여부를 정중히 물어봅니다.',
    '4. 사용자가 보류 중인 예산 초과 항목에 대해 승인하면 `approve_pending_item`, 취소/거절하면 `reject_pending_item`을 호출합니다.',
    '5. 현재 일정이나 남은 예산을 물어보면 추측하지 말고 `get_trip_plan`으로 조회해 정확히 답합니다.',
    '6. 답변은 이동 동선과 예산 현황이 한눈에 보이도록 한국어로 간결하게 정리합니다.',
  ].join('\n');
}

// DB에 대화를 저장할 때 쓰는 에이전트 고유 키 (NestJS @Entity('name')처럼 함수명을 바꿔도 기존 세션 유지)
TripMateAgent.agentName = 'tripmate';

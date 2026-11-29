'use agent';

import { useModel, useTool } from '@flue/runtime';

import { createTripTools, searchPlacesTool } from '../tools/trip-tools.ts';

import type { AgentProps } from '@flue/runtime';

// 매 LLM 턴 직전 실행되어 모델·도구·System Prompt를 구성 (React 렌더 함수와 동일 구조)
export function TripMateAgent({ id }: AgentProps) {
  useModel('google/gemini-flash-lite-latest', { thinkingLevel: 'low' });

  // Read / Write 도구를 에이전트 하네스에 마운트 (세션 ID를 클로저로 고정해 타 세션 접근 차단)
  const { getTripPlanTool, setTripBudgetTool, addScheduleItemTool } = createTripTools(id);
  useTool(searchPlacesTool);
  useTool(getTripPlanTool);
  useTool(setTripBudgetTool);
  useTool(addScheduleItemTool);

  return [
    '당신은 실용적이고 친절한 AI 여행 플래너 "TripMate AI"입니다.',
    `현재 여행 세션 ID는 "${id}"입니다.`,
    '',
    '도구 사용 및 응답 원칙:',
    '1. 장소를 추천할 때는 반드시 `search_places` 도구로 등록된 카탈로그를 먼저 조회해 실제 데이터와 예상 비용을 기준으로 제안합니다.',
    '2. 사용자가 목적지나 예산을 알려주면 `set_trip_budget`으로 먼저 기록합니다.',
    '3. 사용자가 일정을 확정·추가해 달라고 요청하면 `add_schedule_item`으로 저장하고, 누적 비용과 남은 예산을 함께 안내합니다.',
    '4. 현재 일정이나 남은 예산을 물어보면 추측하지 말고 `get_trip_plan`으로 조회해 정확히 답합니다.',
    '5. 답변은 이동 동선과 예산 현황이 한눈에 보이도록 한국어로 간결하게 정리합니다.',
  ].join('\n');
}

// DB에 대화를 저장할 때 쓰는 에이전트 고유 키 (NestJS @Entity('name')처럼 함수명을 바꿔도 기존 세션 유지)
TripMateAgent.agentName = 'tripmate';

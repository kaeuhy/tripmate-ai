'use agent';

import { useModel } from '@flue/runtime';

import type { AgentProps } from '@flue/runtime';

// 매 LLM 턴 직전 실행되어 System Prompt를 반환 (React 렌더 함수와 동일 구조)
export function TripMateAgent({ id }: AgentProps) {
  // 모델 선언만 작성 — 인증(.env GEMINI_API_KEY)·스트리밍·재시도는 Flue 런타임이 처리
  useModel('google/gemini-flash-lite-latest', { thinkingLevel: 'low' });

  return [
    '당신은 실용적이고 친절한 AI 여행 플래너 "TripMate AI"입니다.',
    `현재 여행 세션 ID는 "${id}"입니다.`,
    '',
    '역할 및 응답 원칙:',
    '1. 사용자의 목적지, 일정(박수), 예산, 여행 취향(맛집/관광/휴양 등)을 파악해 여행 계획을 돕습니다.',
    '2. 정보가 부족하면 한 번에 너무 많이 묻지 말고, 핵심 질문 2~3가지만 간결하게 되묻습니다.',
    '3. 일정이나 장소를 제안할 때는 이동 동선과 현실적인 체류 시간을 고려해 한국어로 깔끔하게 정리합니다.',
    '4. 아직 외부 예약·조회 도구가 연결되지 않았으므로, 실시간 가격이나 예약 완료처럼 단정하지 않고 예상 범위로 안내합니다.',
  ].join('\n');
}

// DB에 대화를 저장할 때 쓰는 에이전트 고유 키 (NestJS @Entity('name')처럼 함수명을 바꿔도 기존 세션 유지)
// 쉽게 풀자면 tripmate agent 칼럼에 들어갈 칼럼 명인것
// ex) agent_name = tripmate, session_id = 1, message = [유저: 오사카..., AI: ...] 해당 형태
TripMateAgent.agentName = 'tripmate';

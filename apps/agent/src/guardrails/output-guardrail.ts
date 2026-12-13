export type GuardrailCategory = 'model_identity' | 'internal_tool' | 'system_prompt';

export type GuardrailResult =
  | { blocked: false; text: string }
  | { blocked: true; text: string; category: GuardrailCategory; matched: string };

type GuardrailRule = {
  category: GuardrailCategory;
  pattern: RegExp;
};

const SAFE_FALLBACK_REPLY =
  '저는 AI 여행 플래너 TripMate AI입니다. 여행지 추천, 예산 관리, 일정 정리와 일정표 작성을 도와드릴 수 있어요. 어디로 여행을 계획 중이신가요?';

// 경량 모델의 우발적 내부 정보 노출을 차단하기 위한 출력 규칙
// (예: "구글 맵" 같은 정상 여행 표현 오탐을 피하기 위해 모델·도구 식별 패턴만 좁게 지정)
const OUTPUT_GUARDRAIL_RULES: readonly GuardrailRule[] = [
  {
    category: 'model_identity',
    pattern:
      /\b(gemini(?:-[\w.-]+)?|google\s*(?:ai|deepmind)|large\s+language\s+model)\b|제미나이|대규모\s*언어\s*모델/i,
  },
  {
    category: 'internal_tool',
    pattern:
      /\b(search_places|get_trip_plan|set_trip_budget|add_schedule_item|remove_schedule_item|approve_pending_item|reject_pending_item|activate_skill|itinerary-guide)\b/i,
  },
  {
    category: 'system_prompt',
    pattern: /도구·스킬\s*사용\s*및\s*응답\s*원칙|\bpending_approval\b/i,
  },
];

export function applyOutputGuardrail(text: string): GuardrailResult {
  for (const rule of OUTPUT_GUARDRAIL_RULES) {
    const match = rule.pattern.exec(text);
    if (match) {
      return {
        blocked: true,
        text: SAFE_FALLBACK_REPLY,
        category: rule.category,
        matched: match[0],
      };
    }
  }

  return { blocked: false, text };
}

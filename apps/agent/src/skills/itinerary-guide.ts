import { defineSkill } from '@flue/runtime';

// Progressive Disclosure: 평소엔 name + description 한 줄만 프롬프트에 노출되고,
// 일정표 정리/내보내기 요청 시 모델이 `activate_skill`로 호출할 때만 전체 가이드가 로드됨
export const itineraryGuideSkill = defineSkill({
  name: 'itinerary-guide',
  description:
    '확정된 여행 일정을 동선 효율 순으로 정리하고, 마크다운 일정표(itinerary.md)와 준비물 체크리스트를 작성할 때 사용합니다.',
  instructions: [
    '# TripMate 일정표(itinerary.md) 작성 가이드',
    '',
    '## 절차',
    '1. 먼저 `get_trip_plan` 도구로 현재 확정된 목적지, 예산, 일정 목록을 조회합니다.',
    '2. 같은 일차(day) 안의 장소는 권역(예: 난바/도톤보리 → 우메다) 이동 동선이 자연스럽도록 시간대 순으로 정리합니다.',
    '3. 샌드박스의 `write` 도구로 현재 작업 디렉토리에 `itinerary.md` 파일을 생성(또는 덮어쓰기)합니다.',
    '4. 파일 작성 후 사용자에게 생성 완료 사실과 핵심 요약(총 비용·남은 예산)을 알려줍니다.',
    '',
    '## `itinerary.md` 필수 포맷',
    '```markdown',
    '# <목적지> 여행 일정표',
    '',
    '- **총 예산:** <budgetKrw>원',
    '- **예상 누적 비용:** <totalCostKrw>원',
    '- **남은 예산:** <remainingBudgetKrw>원',
    '',
    '## Day 1',
    '- **[시간대]** 장소명 (지역) — 예상 비용원 · 간단한 동선/팁 메모',
    '',
    '## 준비물 체크리스트',
    '- [ ] 여권 / 항공권·숙소 바우처',
    '- [ ] 해외 결제 카드 / 교통카드(이코카·스이카 등)',
    '- [ ] 목적지·일정 특성에 맞춘 추가 준비물 2~3개',
    '```',
  ].join('\n'),
});

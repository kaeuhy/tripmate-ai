import { defineTool } from '@flue/runtime';
import * as v from 'valibot';

import { MOCK_PLACES } from '../data/mock-places.ts';
import { addScheduleItem, getTripPlan, setTripBudget } from '../data/trip-store.ts';

// [Read Tool] 외부/카탈로그 장소 검색 — 세션 상태와 무관하므로 최상위에서 1회 정의
export const searchPlacesTool = defineTool({
  name: 'search_places',
  description:
    '목적지 도시의 추천 맛집, 숙소, 관광지, 카페 목록과 예상 비용(원)을 검색합니다. 장소를 추천하기 전에 먼저 호출하세요.',
  input: v.object({
    city: v.pipe(v.string(), v.description('검색할 도시명 (예: 오사카, 도쿄)')),
    category: v.optional(
      v.pipe(
        v.picklist(['food', 'hotel', 'attraction', 'cafe']),
        v.description('필터링할 장소 카테고리 (생략 시 전체 조회)'),
      ),
    ),
    maxCostKrw: v.optional(
      v.pipe(v.number(), v.minValue(0), v.description('최대 예상 비용 상한(원)')),
    ),
  }),
  async run({ data }) {
    const results = MOCK_PLACES.filter((place) => {
      const matchesCity = place.city.includes(data.city);
      const matchesCategory = !data.category || place.category === data.category;
      const matchesCost =
        data.maxCostKrw === undefined || place.estimatedCostKrw <= data.maxCostKrw;
      return matchesCity && matchesCategory && matchesCost;
    });

    return {
      output: {
        count: results.length,
        places: results,
      },
    };
  },
});

// 세션 ID(tripId)를 LLM 인자로 받지 않고 클로저로 고정 주입해 타 세션 데이터 접근을 차단
export function createTripTools(tripId: string) {
  // [Read Tool] 현재 여행 세션의 확정된 일정 및 예산 현황 조회
  const getTripPlanTool = defineTool({
    name: 'get_trip_plan',
    description:
      '현재 여행 세션에 저장된 목적지, 총 예산, 등록된 일정 목록과 누적 비용을 조회합니다.',
    async run() {
      const plan = getTripPlan(tripId);
      const totalCostKrw = plan.items.reduce((sum, item) => sum + item.estimatedCostKrw, 0);
      const remainingBudgetKrw = plan.budgetKrw === null ? null : plan.budgetKrw - totalCostKrw;

      return {
        output: {
          ...plan,
          totalCostKrw,
          remainingBudgetKrw,
        },
      };
    },
  });

  // [Write Tool] 여행 목적지와 총 예산 저장/갱신
  const setTripBudgetTool = defineTool({
    name: 'set_trip_budget',
    description: '사용자가 말한 여행 목적지와 총 예산(원 단위)을 현재 여행 계획에 저장합니다.',
    input: v.object({
      destination: v.pipe(v.string(), v.description('여행 목적지 도시명 (예: 오사카)')),
      budgetKrw: v.pipe(
        v.number(),
        v.minValue(10_000),
        v.description('총 여행 예산 (원 단위 숫자)'),
      ),
    }),
    async run({ data }) {
      const plan = setTripBudget(tripId, data.destination, data.budgetKrw);
      return { output: plan };
    },
  });

  // [Write Tool] 일자별 일정 항목 추가 및 남은 예산 재계산
  const addScheduleItemTool = defineTool({
    name: 'add_schedule_item',
    description:
      '현재 여행 계획의 특정 일차(day)와 시간대에 일정 항목을 추가하고 누적 비용을 계산합니다.',
    input: v.object({
      day: v.pipe(
        v.number(),
        v.integer(),
        v.minValue(1),
        v.description('여행 몇 일차인지 (1부터 시작)'),
      ),
      timeSlot: v.pipe(
        v.picklist(['morning', 'lunch', 'afternoon', 'dinner', 'evening']),
        v.description('일정 시간대'),
      ),
      title: v.pipe(v.string(), v.description('장소명 또는 일정 제목')),
      area: v.pipe(v.string(), v.description('지역명 (예: 난바/도톤보리, 우메다)')),
      estimatedCostKrw: v.pipe(
        v.number(),
        v.minValue(0),
        v.description('예상 비용 (원 단위 숫자)'),
      ),
      notes: v.optional(v.pipe(v.string(), v.description('간단한 메모 (선택)'))),
    }),
    async run({ data }) {
      const result = addScheduleItem(tripId, data);
      return {
        output: {
          addedItem: result.addedItem,
          totalCostKrw: result.totalCostKrw,
          remainingBudgetKrw: result.remainingBudgetKrw,
          isOverBudget: result.remainingBudgetKrw !== null && result.remainingBudgetKrw < 0,
        },
      };
    },
  });

  return {
    getTripPlanTool,
    setTripBudgetTool,
    addScheduleItemTool,
  };
}

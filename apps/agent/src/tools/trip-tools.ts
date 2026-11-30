import { defineTool } from '@flue/runtime';
import * as v from 'valibot';

import { MOCK_PLACES } from '../data/mock-places.ts';
import { addScheduleItem, getTripPlan, setTripBudget } from '../data/trip-store.ts';

import type { StateSetter } from '@flue/runtime';

import type { ScheduleItem } from '../data/trip-store.ts';

export type PendingOverBudgetItem = {
  item: Omit<ScheduleItem, 'id'>;
  projectedTotalKrw: number;
  budgetKrw: number;
  overBudgetKrw: number;
  // 요청을 발생시킨 유저 메시지 본문 (같은 턴 셀프 승인 방지용)
  requestedByMessage: string;
};

type ApprovalState = {
  currentMessage: string;
  pendingItem: PendingOverBudgetItem | null;
  setPendingItem: StateSetter<PendingOverBudgetItem | null>;
};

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

// 세션 ID(tripId)를 클로저로 고정 주입하고, 예산 초과 승인 상태(usePersistentState)와 연동
export function createTripTools(tripId: string, approval: ApprovalState) {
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
          pendingApproval: approval.pendingItem,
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
      budgetKrw: v.pipe(v.number(), v.minValue(10_000), v.description('총 여행 예산 (원 단위)')),
    }),
    async run({ data }) {
      const plan = setTripBudget(tripId, data.destination, data.budgetKrw);
      return { output: plan };
    },
  });

  // [Write Tool] 일자별 일정 항목 추가 — 예산 초과 시 저장하지 않고 승인 대기 상태로 보류
  const addScheduleItemTool = defineTool({
    name: 'add_schedule_item',
    description:
      '현재 여행 계획의 특정 일차(day)와 시간대에 일정 항목을 추가합니다. 총 예산을 초과하면 즉시 저장하지 않고 승인 대기 상태로 보류됩니다.',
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
      const plan = getTripPlan(tripId);
      const currentTotalKrw = plan.items.reduce((sum, item) => sum + item.estimatedCostKrw, 0);
      const projectedTotalKrw = currentTotalKrw + data.estimatedCostKrw;

      // 예산 초과 가드: trips.json에 쓰지 않고 SQLite 영속 상태(pendingItem)에 보류
      if (plan.budgetKrw !== null && projectedTotalKrw > plan.budgetKrw) {
        const overBudgetKrw = projectedTotalKrw - plan.budgetKrw;
        approval.setPendingItem({
          item: data,
          projectedTotalKrw,
          budgetKrw: plan.budgetKrw,
          overBudgetKrw,
          requestedByMessage: approval.currentMessage,
        });

        return {
          output: {
            status: 'pending_approval',
            message:
              '예산을 초과하여 저장을 보류했습니다. 사용자에게 초과 금액을 알리고 진행 여부를 확인하세요.',
            budgetKrw: plan.budgetKrw,
            currentTotalKrw,
            projectedTotalKrw,
            overBudgetKrw,
            pendingItem: data,
          },
        };
      }

      const result = addScheduleItem(tripId, data);
      return {
        output: {
          status: 'added',
          addedItem: result.addedItem,
          totalCostKrw: result.totalCostKrw,
          remainingBudgetKrw: result.remainingBudgetKrw,
        },
      };
    },
  });

  // [Conditional Write Tool] 사용자가 승인했을 때 보류해 둔 원본 항목을 그대로 저장
  const approvePendingItemTool = defineTool({
    name: 'approve_pending_item',
    description:
      '사용자가 예산 초과 일정 추가를 명시적으로 승인했을 때 호출합니다. 보류 중인 원본 항목을 여행 계획에 반영합니다.',
    async run() {
      if (!approval.pendingItem) {
        return { output: { status: 'no_pending_item' } };
      }

      const result = addScheduleItem(tripId, approval.pendingItem.item);
      approval.setPendingItem(null);

      return {
        output: {
          status: 'approved_and_added',
          addedItem: result.addedItem,
          totalCostKrw: result.totalCostKrw,
          remainingBudgetKrw: result.remainingBudgetKrw,
        },
      };
    },
  });

  // [Conditional Write Tool] 사용자가 예산 초과 일정을 거절했을 때 보류 상태 해제
  const rejectPendingItemTool = defineTool({
    name: 'reject_pending_item',
    description:
      '사용자가 예산 초과 일정 추가를 거절하거나 취소했을 때 호출합니다. 보류 중인 항목을 폐기합니다.',
    async run() {
      if (!approval.pendingItem) {
        return { output: { status: 'no_pending_item' } };
      }

      const discardedTitle = approval.pendingItem.item.title;
      approval.setPendingItem(null);

      return {
        output: {
          status: 'rejected',
          discardedTitle,
        },
      };
    },
  });

  return {
    getTripPlanTool,
    setTripBudgetTool,
    addScheduleItemTool,
    approvePendingItemTool,
    rejectPendingItemTool,
  };
}

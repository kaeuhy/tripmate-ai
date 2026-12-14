import { MapPin, RefreshCw, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TIME_SLOT_LABELS, cn, formatKrw } from '@/lib/utils';

import type { ScheduleItem, TripPlanSummary } from '@tripmate/shared';

type ItineraryBoardProps = {
  plan: TripPlanSummary | null;
  loading: boolean;
  error: string | null;
  deletingId: string | null;
  onRefresh: () => void;
  onDeleteItem: (itemId: string) => void;
  onQuickPrompt: (prompt: string) => void;
};

const QUICK_PROMPTS = [
  '오사카 여행 예산 40만원으로 설정해줘',
  '오사카 맛집이랑 관광지 추천해줘',
  '1일차 저녁으로 추천 맛집 하나 일정에 넣어줘',
];

function groupByDay(items: ScheduleItem[]): Array<[number, ScheduleItem[]]> {
  const map = new Map<number, ScheduleItem[]>();
  for (const item of items) {
    const list = map.get(item.day) ?? [];
    list.push(item);
    map.set(item.day, list);
  }
  return [...map.entries()].toSorted(([a], [b]) => a - b);
}

export function ItineraryBoard({
  plan,
  loading,
  error,
  deletingId,
  onRefresh,
  onDeleteItem,
  onQuickPrompt,
}: ItineraryBoardProps) {
  const budgetRatio =
    plan?.budgetKrw && plan.budgetKrw > 0
      ? Math.min((plan.totalCostKrw / plan.budgetKrw) * 100, 100)
      : 0;
  const isOverBudget =
    plan?.remainingBudgetKrw !== null &&
    plan?.remainingBudgetKrw !== undefined &&
    plan.remainingBudgetKrw < 0;

  const groupedDays = groupByDay(plan?.items ?? []);

  return (
    <section className="flex h-full flex-col overflow-hidden border-r border-white/[0.08] bg-[#191917]">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3">
        <h2 className="text-xs font-medium text-[#9b9a94]">여행 일정 · 예산</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRefresh}
          disabled={loading}
          title="일정 새로고침"
          aria-label="일정 새로고침"
        >
          <RefreshCw strokeWidth={1.5} className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
        </Button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {error && (
          <div className="rounded-lg border border-[#d66565]/30 bg-[#d66565]/10 px-3.5 py-2.5 text-xs text-[#e68e8e]">
            {error}
          </div>
        )}

        {/* 목적지 & 예산 요약 */}
        <div className="rounded-xl border border-white/[0.08] bg-[#1f1f1d] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin strokeWidth={1.5} className="h-4 w-4 text-[#d97757]" />
              <span className="text-base font-semibold tracking-tight text-[#ecebe6]">
                {plan?.destination ?? '목적지 미정'}
              </span>
            </div>
            <span className="text-xs font-medium tabular-nums text-[#9b9a94]">
              {plan?.budgetKrw ? `예산 ${formatKrw(plan.budgetKrw)}` : '예산 미설정'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-3.5">
            <div>
              <p className="text-[11px] text-[#8e8d87]">누적 비용</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#ecebe6]">
                {formatKrw(plan?.totalCostKrw ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#8e8d87]">남은 예산</p>
              <p
                className={cn(
                  'mt-0.5 text-sm font-semibold tabular-nums',
                  isOverBudget ? 'text-[#e07a7a]' : 'text-[#ecebe6]',
                )}
              >
                {plan?.remainingBudgetKrw === null || plan?.remainingBudgetKrw === undefined
                  ? '—'
                  : formatKrw(plan.remainingBudgetKrw)}
              </p>
            </div>
          </div>

          {plan?.budgetKrw !== null && plan?.budgetKrw !== undefined && (
            <div className="mt-3.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  isOverBudget ? 'bg-[#d66565]' : 'bg-[#d97757]',
                )}
                style={{ width: `${budgetRatio}%` }}
              />
            </div>
          )}
        </div>

        {/* 일자별 일정 리스트 */}
        {groupedDays.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.09] px-4 py-6">
            <p className="text-sm font-medium text-[#d6d5cf]">등록된 일정이 없습니다</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8e8d87]">
              채팅에서 목적지와 예산을 알려주거나 아래 문장으로 바로 시작해 보세요.
            </p>
            <div className="mt-4 flex flex-col gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onQuickPrompt(prompt)}
                  className="cursor-pointer rounded-lg border border-white/[0.07] bg-[#1f1f1d] px-3 py-2 text-left text-xs text-[#c7c6c0] transition-colors duration-150 hover:border-white/[0.15] hover:text-[#ecebe6]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedDays.map(([day, items]) => (
              <div key={day} className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-xs font-medium text-[#9b9a94]">Day {day}</span>
                  <span className="text-[11px] tabular-nums text-[#6f6e69]">{items.length}개</span>
                </div>
                <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#1f1f1d]">
                  {items.map((item) => (
                    <article
                      key={item.id}
                      className="group flex items-start justify-between gap-3 px-3.5 py-3 transition-colors duration-150 hover:bg-white/[0.025]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Badge>{TIME_SLOT_LABELS[item.timeSlot]}</Badge>
                          <span className="truncate text-xs text-[#8e8d87]">{item.area}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-medium text-[#ecebe6]">{item.title}</h3>
                        {item.notes && (
                          <p className="mt-1 text-xs leading-relaxed text-[#8e8d87]">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-medium tabular-nums text-[#c7c6c0]">
                          {formatKrw(item.estimatedCostKrw)}
                        </span>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="h-7 w-7 opacity-40 transition-opacity duration-150 group-hover:opacity-100"
                          disabled={deletingId === item.id}
                          onClick={() => onDeleteItem(item.id)}
                          title="일정 삭제"
                          aria-label={`${item.title} 삭제`}
                        >
                          <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

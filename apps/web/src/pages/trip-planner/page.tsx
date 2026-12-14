import { CalendarDays, Compass, MessageSquare, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { ChatPanel } from '@/components/chat-panel';
import { ItineraryBoard } from '@/components/itinerary-board';
import { Button } from '@/components/ui/button';
import { useAgentChat } from '@/hooks/use-agent-chat';
import { useTripPlan } from '@/hooks/use-trip-plan';
import { cn } from '@/lib/utils';

const DEFAULT_TRIP_ID = 'osaka-demo';

function createTripId(): string {
  return `trip-${Date.now().toString(36)}`;
}

export function TripPlannerPage() {
  const { tripId: paramTripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();

  const tripId = paramTripId?.trim() || DEFAULT_TRIP_ID;
  const [sessionDraft, setSessionDraft] = useState<string>(tripId);
  const [mobileTab, setMobileTab] = useState<'chat' | 'board'>('chat');

  useEffect(() => {
    setSessionDraft(tripId);
  }, [tripId]);

  const { plan, isLoading, error, deletingId, refresh, deleteItem, invalidatePlan } =
    useTripPlan(tripId);

  const { messages, input, isStreaming, setInput, sendMessage, stop } = useAgentChat({
    sessionId: tripId,
    onTurnComplete: invalidatePlan,
  });

  const switchTrip = (nextId: string) => {
    const trimmed = nextId.trim();
    if (!trimmed || trimmed === tripId) return;
    void navigate(`/trips/${encodeURIComponent(trimmed)}`);
  };

  const handleSend = (overrideText?: string) => {
    setMobileTab('chat');
    void sendMessage(overrideText);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#141413]">
      {/* 플랫 1px 헤어라인 상단 바 */}
      <header className="z-20 flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#191917] px-5 py-2.5">
        <div className="flex items-center gap-2">
          <Compass strokeWidth={1.5} className="h-4 w-4 text-[#d97757]" />
          <span className="text-sm font-semibold tracking-tight text-[#ecebe6]">TripMate</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            switchTrip(sessionDraft);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={sessionDraft}
            onChange={(e) => setSessionDraft(e.target.value)}
            onBlur={() => {
              if (sessionDraft.trim() && sessionDraft !== tripId) {
                switchTrip(sessionDraft);
              }
            }}
            aria-label="여행 세션 ID"
            className="h-8 w-32 rounded-lg border border-white/[0.09] bg-[#141413] px-2.5 text-xs text-[#d6d5cf] focus:border-[#d97757]/60 focus:outline-none sm:w-40"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => switchTrip(createTripId())}
          >
            <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">새 여행</span>
          </Button>
        </form>
      </header>

      {/* 모바일 탭 스위처 */}
      <div className="grid grid-cols-2 border-b border-white/[0.08] bg-[#191917] lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('chat')}
          className={cn(
            'flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors duration-150',
            mobileTab === 'chat'
              ? 'border-[#d97757] text-[#ecebe6]'
              : 'border-transparent text-[#8e8d87]',
          )}
        >
          <MessageSquare strokeWidth={1.5} className="h-3.5 w-3.5" />
          채팅
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('board')}
          className={cn(
            'flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors duration-150',
            mobileTab === 'board'
              ? 'border-[#d97757] text-[#ecebe6]'
              : 'border-transparent text-[#8e8d87]',
          )}
        >
          <CalendarDays strokeWidth={1.5} className="h-3.5 w-3.5" />
          일정 ({plan?.items.length ?? 0})
        </button>
      </div>

      {/* 메인 2분할 워크스페이스 */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[380px_1fr] xl:grid-cols-[420px_1fr]">
        <div className={cn('min-h-0 lg:block', mobileTab === 'board' ? 'block' : 'hidden')}>
          <ItineraryBoard
            plan={plan}
            loading={isLoading}
            error={error}
            deletingId={deletingId}
            onRefresh={refresh}
            onDeleteItem={deleteItem}
            onQuickPrompt={handleSend}
          />
        </div>
        <div className={cn('min-h-0 lg:block', mobileTab === 'chat' ? 'block' : 'hidden')}>
          <ChatPanel
            messages={messages}
            input={input}
            isStreaming={isStreaming}
            onInputChange={setInput}
            onSend={handleSend}
            onStop={stop}
          />
        </div>
      </main>
    </div>
  );
}

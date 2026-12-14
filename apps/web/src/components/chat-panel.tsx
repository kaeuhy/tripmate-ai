import { ArrowUp, Check, Loader2, Square, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { TOOL_LABELS, cn } from '@/lib/utils';

import type { FormEvent, KeyboardEvent } from 'react';

export type ToolActivity = {
  id: string;
  toolName: string;
  status: 'running' | 'done' | 'error';
  durationMs?: number;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  statusText?: string;
  tools?: ToolActivity[];
  guardrailBlocked?: boolean;
  isError?: boolean;
};

type ChatPanelProps = {
  messages: ChatMessage[];
  input: string;
  isStreaming: boolean;
  onInputChange: (value: string) => void;
  onSend: (text?: string) => void;
  onStop: () => void;
};

const STARTER_CHIPS = [
  '오사카 2박 3일 예산 50만원으로 계획 시작해줘',
  '오사카 추천 맛집 알려줘',
  '현재 여행 일정과 남은 예산 확인해줘',
];

export function ChatPanel({
  messages,
  input,
  isStreaming,
  onInputChange,
  onSend,
  onStop,
}: ChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!input.trim() || isStreaming) return;
    onSend();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (input.trim() && !isStreaming) {
        onSend();
      }
    }
  };

  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-[#141413]">
      <div className="flex-1 overflow-y-auto px-4 pt-8 pb-32 sm:px-8">
        <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-7">
          {messages.length === 0 ? (
            <div className="flex flex-col items-start justify-center py-20">
              <h1 className="text-2xl font-semibold tracking-tight text-[#ecebe6]">
                어디로 여행을 계획 중이신가요?
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#8e8d87]">
                목적지와 예산을 말씀해 주시면 장소를 찾고 일정을 정리해 왼쪽 보드에 바로 반영합니다.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onSend(chip)}
                    className="cursor-pointer rounded-lg border border-white/[0.08] bg-[#1d1d1b] px-3 py-2 text-xs text-[#c7c6c0] transition-colors duration-150 hover:border-white/[0.16] hover:text-[#ecebe6]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, index) => {
              const isActiveAssistant =
                isStreaming && msg.role === 'assistant' && index === messages.length - 1;

              return msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl border border-white/[0.08] bg-[#242422] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-[#ecebe6]">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="space-y-2.5">
                  {/* Claude 스타일의 조용한 Tool 실행 로그 */}
                  {msg.tools && msg.tools.length > 0 && (
                    <div className="flex flex-col gap-1 border-l border-white/[0.1] pl-3">
                      {msg.tools.map((tool) => (
                        <div
                          key={tool.id}
                          className="flex items-center gap-2 text-xs text-[#8e8d87]"
                        >
                          {tool.status === 'running' ? (
                            <Loader2
                              strokeWidth={1.5}
                              className="h-3 w-3 animate-spin text-[#d97757]"
                            />
                          ) : tool.status === 'done' ? (
                            <Check strokeWidth={1.5} className="h-3 w-3 text-[#8e8d87]" />
                          ) : (
                            <X strokeWidth={1.5} className="h-3 w-3 text-[#d66565]" />
                          )}
                          <span>{TOOL_LABELS[tool.toolName] ?? tool.toolName}</span>
                          {tool.durationMs !== undefined && (
                            <span className="tabular-nums text-[#63625e]">{tool.durationMs}ms</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.text ? (
                    <div
                      className={cn(
                        'text-[15px] leading-7 whitespace-pre-wrap',
                        msg.isError ? 'text-[#e07a7a]' : 'text-[#e3e2dc]',
                      )}
                    >
                      {msg.text}
                      {isActiveAssistant && (
                        <span
                          aria-hidden="true"
                          className="ml-0.5 inline-block h-4 w-[2px] animate-pulse bg-[#d97757] align-middle"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#8e8d87]">
                      <Loader2
                        strokeWidth={1.5}
                        className="h-3.5 w-3.5 animate-spin text-[#d97757]"
                      />
                      <span>{msg.statusText || '응답을 정리하고 있습니다...'}</span>
                    </div>
                  )}

                  {msg.guardrailBlocked && (
                    <p className="text-[11px] text-[#6f6e69]">
                      출력 가드레일 정책이 적용된 응답입니다.
                    </p>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* 하단 플로팅 입력바 (절제된 뉴트럴 글래스 1곳만 적용) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141413] via-[#141413]/90 to-transparent px-4 pt-8 pb-5 sm:px-8">
        <form
          onSubmit={handleSubmit}
          className="composer-glass pointer-events-auto mx-auto flex w-full max-w-[68ch] items-end gap-2 rounded-2xl px-3.5 py-2.5"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="메시지를 입력하세요..."
            className="max-h-36 min-h-[34px] flex-1 resize-none bg-transparent py-1.5 text-sm text-[#ecebe6] placeholder:text-[#6f6e69] focus:outline-none"
          />
          {isStreaming ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onStop}
              title="응답 중지"
              aria-label="응답 중지"
            >
              <Square strokeWidth={1.5} className="h-3.5 w-3.5 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="accent"
              size="icon"
              disabled={!input.trim()}
              title="메시지 전송"
              aria-label="메시지 전송"
            >
              <ArrowUp strokeWidth={1.75} className="h-4 w-4" />
            </Button>
          )}
        </form>
      </div>
    </section>
  );
}

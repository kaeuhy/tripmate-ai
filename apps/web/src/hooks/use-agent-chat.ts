import { useCallback, useEffect, useRef, useState } from 'react';

import { streamAgentChat } from '@/api/chat-sse';

import type { ChatMessage } from '@/components/chat-panel';

type UseAgentChatOptions = {
  sessionId: string;
  onTurnComplete?: () => void;
};

// Agent SSE 스트리밍 + 60fps requestAnimationFrame 텍스트 스무딩 커스텀 훅
export function useAgentChat({ sessionId, onTurnComplete }: UseAgentChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const targetTextRef = useRef<string>('');
  const displayedLenRef = useRef<number>(0);

  const cancelSmoothing = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  // 세션(URL tripId) 변경 또는 언마운트 시 진행 중인 스트림·스무딩 정리
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    cancelSmoothing();
    targetTextRef.current = '';
    displayedLenRef.current = 0;
    setIsStreaming(false);
    setMessages([]);
  }, [sessionId, cancelSmoothing]);

  useEffect(() => cancelSmoothing, [cancelSmoothing]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    cancelSmoothing();
  }, [cancelSmoothing]);

  const sendMessage = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? input).trim();
      if (!text || isStreaming) return;

      if (!overrideText) setInput('');

      const userMsgId = `u-${Date.now()}`;
      const assistantMsgId = `a-${Date.now() + 1}`;
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text },
        { id: assistantMsgId, role: 'assistant', text: '', tools: [] },
      ]);

      cancelSmoothing();
      targetTextRef.current = '';
      displayedLenRef.current = 0;

      let streamEnded = false;

      const startSmoothing = () => {
        if (rafIdRef.current !== null) return;

        const tick = () => {
          const target = targetTextRef.current;
          const remaining = target.length - displayedLenRef.current;

          if (remaining > 0) {
            // 남은 길이에 비례해 부드럽게 가속 (최소 2글자/프레임)
            const step = Math.max(2, Math.ceil(remaining / 10));
            displayedLenRef.current = Math.min(target.length, displayedLenRef.current + step);
            const slice = target.slice(0, displayedLenRef.current);

            setMessages((prev) =>
              prev.map((msg) => (msg.id === assistantMsgId ? { ...msg, text: slice } : msg)),
            );
          }

          if (displayedLenRef.current < targetTextRef.current.length || !streamEnded) {
            rafIdRef.current = requestAnimationFrame(tick);
          } else {
            rafIdRef.current = null;
            setIsStreaming(false);
          }
        };

        rafIdRef.current = requestAnimationFrame(tick);
      };

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      try {
        await streamAgentChat({
          sessionId,
          message: text,
          signal: controller.signal,
          onEvent(event) {
            if (event.type === 'tool_start') {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMsgId
                    ? {
                        ...msg,
                        tools: [
                          ...(msg.tools ?? []),
                          {
                            id: `${event.toolName}-${Date.now()}-${Math.random()}`,
                            toolName: event.toolName,
                            status: 'running',
                          },
                        ],
                      }
                    : msg,
                ),
              );
            } else if (event.type === 'tool_end') {
              setMessages((prev) =>
                prev.map((msg) => {
                  if (msg.id !== assistantMsgId) return msg;
                  const tools = [...(msg.tools ?? [])];
                  const targetIdx = tools.findLastIndex(
                    (t) => t.toolName === event.toolName && t.status === 'running',
                  );
                  if (targetIdx >= 0) {
                    tools[targetIdx] = {
                      ...tools[targetIdx],
                      status: event.isError ? 'error' : 'done',
                      durationMs: event.durationMs,
                    };
                  }
                  return { ...msg, tools };
                }),
              );
            } else if (event.type === 'status') {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMsgId ? { ...msg, statusText: event.message } : msg,
                ),
              );
            } else if (event.type === 'text_delta') {
              targetTextRef.current += event.text;
              startSmoothing();
            } else if (event.type === 'message') {
              if (event.guardrailBlocked) {
                cancelSmoothing();
                targetTextRef.current = event.text;
                displayedLenRef.current = event.text.length;
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === assistantMsgId
                      ? { ...msg, text: event.text, guardrailBlocked: true }
                      : msg,
                  ),
                );
              } else {
                targetTextRef.current = event.text;
                startSmoothing();
              }
            } else if (event.type === 'error') {
              cancelSmoothing();
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMsgId ? { ...msg, text: event.message, isError: true } : msg,
                ),
              );
            } else if (event.type === 'done') {
              onTurnComplete?.();
            }
          },
        });
      } catch (error) {
        cancelSmoothing();
        if (error instanceof DOMException && error.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId && !msg.text
                ? { ...msg, text: '응답 생성을 중지했습니다.' }
                : msg,
            ),
          );
        } else {
          const message = error instanceof Error ? error.message : '에이전트 연결에 실패했습니다.';
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId ? { ...msg, text: message, isError: true } : msg,
            ),
          );
        }
        setIsStreaming(false);
      } finally {
        streamEnded = true;
        abortRef.current = null;
        if (rafIdRef.current === null) {
          setIsStreaming(false);
        }
        onTurnComplete?.();
      }
    },
    [cancelSmoothing, input, isStreaming, onTurnComplete, sessionId],
  );

  return {
    messages,
    input,
    isStreaming,
    setInput,
    sendMessage,
    stop,
  };
}

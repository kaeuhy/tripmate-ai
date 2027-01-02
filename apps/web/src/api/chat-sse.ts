import { createClientRequestId } from '@/lib/request-id';

export type AgentSseEvent =
  | { type: 'tool_start'; toolName: string; args?: unknown }
  | { type: 'tool_end'; toolName: string; isError: boolean; durationMs: number }
  | { type: 'text_delta'; text: string }
  | { type: 'status'; message: string }
  | { type: 'message'; sessionId: string; text: string; guardrailBlocked: boolean }
  | { type: 'error'; message: string }
  | { type: 'done' };

type StreamChatOptions = {
  sessionId: string;
  message: string;
  onEvent: (event: AgentSseEvent) => void;
  signal?: AbortSignal;
};

function parseSseBlock(block: string): AgentSseEvent | null {
  const lines = block.split('\n');
  const eventName = lines
    .find((line) => line.startsWith('event: '))
    ?.slice(7)
    .trim();
  const dataLine = lines.find((line) => line.startsWith('data: '))?.slice(6);

  if (!eventName) return null;
  if (eventName === 'done') return { type: 'done' };
  if (!dataLine) return null;

  const payload = JSON.parse(dataLine) as Record<string, unknown>;
  switch (eventName) {
    case 'tool_start':
      return {
        type: 'tool_start',
        toolName: String(payload.toolName ?? ''),
        args: payload.args,
      };
    case 'tool_end':
      return {
        type: 'tool_end',
        toolName: String(payload.toolName ?? ''),
        isError: Boolean(payload.isError),
        durationMs: Number(payload.durationMs ?? 0),
      };
    case 'text_delta':
      return {
        type: 'text_delta',
        text: String(payload.text ?? ''),
      };
    case 'status':
      return {
        type: 'status',
        message: String(payload.message ?? ''),
      };
    case 'message':
      return {
        type: 'message',
        sessionId: String(payload.sessionId ?? ''),
        text: String(payload.text ?? ''),
        guardrailBlocked: Boolean(payload.guardrailBlocked),
      };
    case 'error':
      return {
        type: 'error',
        message: String(payload.message ?? '알 수 없는 오류가 발생했습니다.'),
      };
    default:
      return null;
  }
}

// 브라우저 기본 EventSource는 POST를 지원하지 않으므로 fetch + ReadableStream으로 SSE 파싱
export async function streamAgentChat({
  sessionId,
  message,
  onEvent,
  signal,
}: StreamChatOptions): Promise<void> {
  const response = await fetch('/agent/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': createClientRequestId(),
    },
    body: JSON.stringify({ sessionId, message }),
    signal,
  });

  if (!response.ok || !response.body) {
    let errorMsg = `에이전트 서버 응답 오류 (HTTP ${response.status})`;
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) errorMsg = json.error;
    } catch {
      // JSON 본문 없음
    }
    throw new Error(errorMsg);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed) continue;
      const parsed = parseSseBlock(trimmed);
      if (parsed) onEvent(parsed);
    }
  }
}

import { createServer } from 'node:http';

import * as v from 'valibot';

import { applyOutputGuardrail } from '../guardrails/output-guardrail.ts';

import type { IncomingMessage, Server, ServerResponse } from 'node:http';

const ChatRequestSchema = v.object({
  sessionId: v.pipe(v.string(), v.trim(), v.minLength(1, 'sessionId는 비어 있을 수 없습니다.')),
  message: v.pipe(v.string(), v.trim(), v.minLength(1, 'message는 비어 있을 수 없습니다.')),
});

export type ChatStreamEvent =
  | { type: 'tool_start'; toolName: string; args?: unknown }
  | { type: 'tool_end'; toolName: string; isError: boolean; durationMs: number }
  | { type: 'text_delta'; text: string };

export type ChatRunner = {
  runTurn(
    sessionId: string,
    message: string,
    onEvent: (event: ChatStreamEvent) => void,
    signal: AbortSignal,
  ): Promise<string>;
};

export type AgentServerOptions = {
  timeoutMs?: number;
  slowNoticeMs?: number;
};

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_SLOW_NOTICE_MS = 10_000;

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function writeSseEvent(res: ServerResponse, eventName: string, data: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(raw) as unknown;
}

// Node 내장 http 기반 Agent SSE 서버 (GET /health, POST /chat)
export function createAgentServer(runner: ChatRunner, options?: AgentServerOptions): Server {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const slowNoticeMs = options?.slowNoticeMs ?? DEFAULT_SLOW_NOTICE_MS;

  return createServer(async (req, res) => {
    setCorsHeaders(res);

    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, { status: 'ok', service: 'tripmate-agent' });
      return;
    }

    if (method === 'POST' && url.pathname === '/chat') {
      let body: unknown;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: '유효한 JSON 요청 본문이 필요합니다.' });
        return;
      }

      const parsed = v.safeParse(ChatRequestSchema, body);
      if (!parsed.success) {
        sendJson(res, 400, {
          error: parsed.issues.map((issue) => issue.message).join(', '),
        });
        return;
      }

      const { sessionId, message } = parsed.output;

      // SSE 응답 헤더 설정 (X-Accel-Buffering: no + flushHeaders + TCP NoDelay로 즉시 전송)
      req.socket?.setNoDelay?.(true);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders?.();

      let closed = false;
      let timedOut = false;
      const turnController = new AbortController();

      req.on('close', () => {
        closed = true;
        if (!turnController.signal.aborted) {
          turnController.abort(new Error('CLIENT_DISCONNECTED'));
        }
      });

      const slowTimer = setTimeout(() => {
        if (!closed && !turnController.signal.aborted) {
          writeSseEvent(res, 'status', {
            message: 'AI 서버 혼잡으로 응답이 평소보다 지연되고 있습니다...',
          });
        }
      }, slowNoticeMs);

      const timeoutTimer = setTimeout(() => {
        timedOut = true;
        turnController.abort(new Error('TURN_TIMEOUT'));
      }, timeoutMs);

      try {
        const rawReply = await runner.runTurn(
          sessionId,
          message,
          (streamEvent) => {
            if (closed) return;
            if (streamEvent.type === 'text_delta') {
              clearTimeout(slowTimer);
            }
            writeSseEvent(res, streamEvent.type, streamEvent);
          },
          turnController.signal,
        );

        if (closed) return;

        const guarded = applyOutputGuardrail(rawReply);
        writeSseEvent(res, 'message', {
          sessionId,
          text: guarded.text,
          guardrailBlocked: guarded.blocked,
        });
        writeSseEvent(res, 'done', {});
      } catch (error) {
        if (!closed) {
          const errorMessage = timedOut
            ? `AI 응답 시간이 초과되었습니다(${Math.round(timeoutMs / 1000)}초). 잠시 후 다시 시도해 주세요.`
            : error instanceof Error
              ? error.message
              : String(error);
          writeSseEvent(res, 'error', { message: errorMessage });
        }
      } finally {
        clearTimeout(slowTimer);
        clearTimeout(timeoutTimer);
        if (!res.writableEnded) {
          res.end();
        }
      }
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  });
}

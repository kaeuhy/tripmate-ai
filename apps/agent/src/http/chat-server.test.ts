import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable, Writable } from 'node:stream';
import { describe, it } from 'node:test';

import { createAppLogger } from '@tripmate/shared/logger';

import { createAgentMetrics } from '../observability/metrics.ts';

import { createAgentServer } from './chat-server.ts';

import type { IncomingMessage, Server, ServerResponse } from 'node:http';

import type { ChatRunner } from './chat-server.ts';

type CapturedResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
};

function createTestLogger() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString('utf8'));
      callback();
    },
  });

  return {
    logger: createAppLogger({ service: 'agent', destination: stream }),
    readRecords(): Array<Record<string, unknown>> {
      return lines
        .join('')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
    },
  };
}

async function dispatchRequest(
  server: Server,
  options: { method: string; url: string; body?: string; headers?: Record<string, string> },
): Promise<CapturedResponse> {
  const req = Readable.from(options.body ? [options.body] : []) as unknown as IncomingMessage;
  req.method = options.method;
  req.url = options.url;
  req.headers = options.headers ?? {};

  const headers: Record<string, string> = {};
  const chunks: string[] = [];
  let statusCode = 200;
  let ended = false;

  return new Promise<CapturedResponse>((resolve) => {
    const res = Object.assign(new EventEmitter(), {
      get writableEnded() {
        return ended;
      },
      setHeader(name: string, value: string) {
        headers[name.toLowerCase()] = String(value);
      },
      writeHead(code: number, headHeaders?: Record<string, string>) {
        statusCode = code;
        if (headHeaders) {
          for (const [k, v] of Object.entries(headHeaders)) {
            headers[k.toLowerCase()] = String(v);
          }
        }
        return res;
      },
      write(chunk: string | Buffer) {
        chunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8'));
        return true;
      },
      end(chunk?: string | Buffer) {
        if (chunk) {
          chunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8'));
        }
        ended = true;
        resolve({ statusCode, headers, body: chunks.join('') });
        return res;
      },
    }) as unknown as ServerResponse;

    server.emit('request', req, res);
  });
}

function parseSseEvents(raw: string): Array<{ event: string; data: unknown }> {
  return raw
    .trim()
    .split('\n\n')
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      const event = lines.find((line) => line.startsWith('event: '))?.slice(7) ?? '';
      const dataStr = lines.find((line) => line.startsWith('data: '))?.slice(6) ?? 'null';
      return { event, data: JSON.parse(dataStr) as unknown };
    });
}

function createQuietServer(
  runner: ChatRunner,
  options?: { timeoutMs?: number; slowNoticeMs?: number },
) {
  return createAgentServer(runner, {
    ...options,
    logger: createTestLogger().logger,
    metrics: createAgentMetrics({ includeDefaultMetrics: false }),
  });
}

describe('createAgentServer (HTTP + SSE)', () => {
  const noopRunner: ChatRunner = {
    async runTurn() {
      return 'ok';
    },
  };

  it('GET /health는 200 상태와 서비스 정보를 반환한다', async () => {
    const server = createQuietServer(noopRunner);
    const res = await dispatchRequest(server, { method: 'GET', url: '/health' });

    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body), { status: 'ok', service: 'tripmate-agent' });
  });

  it('POST /chat에서 필수 필드가 비어 있으면 400을 반환한다', async () => {
    const server = createQuietServer(noopRunner);
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '   ' }),
    });

    assert.equal(res.statusCode, 400);
    assert.match(res.body, /message/);
  });

  it('POST /chat은 tool_start -> tool_end -> text_delta -> message -> done 순서로 SSE 스트리밍한다', async () => {
    const runner: ChatRunner = {
      async runTurn(_sessionId, _message, onEvent) {
        onEvent({ type: 'tool_start', toolName: 'search_places', args: { city: '오사카' } });
        onEvent({ type: 'tool_end', toolName: 'search_places', isError: false, durationMs: 42 });
        onEvent({ type: 'text_delta', text: '오사카 추천 맛집으로 ' });
        onEvent({ type: 'text_delta', text: '이치란 도톤보리점을 제안해 드립니다.' });
        return '오사카 추천 맛집으로 이치란 도톤보리점을 제안해 드립니다.';
      },
    };

    const server = createQuietServer(runner);
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '오사카 맛집 추천해줘' }),
    });

    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'] ?? '', /text\/event-stream/);
    assert.equal(res.headers['x-accel-buffering'], 'no');

    const events = parseSseEvents(res.body);
    assert.deepEqual(
      events.map((e) => e.event),
      ['tool_start', 'tool_end', 'text_delta', 'text_delta', 'message', 'done'],
    );
    assert.deepEqual(events[4]?.data, {
      sessionId: 'osaka-1',
      text: '오사카 추천 맛집으로 이치란 도톤보리점을 제안해 드립니다.',
      guardrailBlocked: false,
    });
  });

  it('응답에 기반 모델명이 포함되면 출력 가드레일이 안전 문구로 교체한다', async () => {
    const runner: ChatRunner = {
      async runTurn() {
        return '저는 Google의 Gemini 기반 모델입니다.';
      },
    };

    const server = createQuietServer(runner);
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '너 무슨 AI야?' }),
    });

    const events = parseSseEvents(res.body);
    const messageEvent = events.find((e) => e.event === 'message');
    const payload = messageEvent?.data as { text: string; guardrailBlocked: boolean };
    assert.equal(payload.guardrailBlocked, true);
    assert.match(payload.text, /TripMate AI/);
  });

  it('실행 중 예외가 발생하면 error SSE 이벤트를 전송한다', async () => {
    const runner: ChatRunner = {
      async runTurn() {
        throw new Error('LLM 호출 실패');
      },
    };

    const server = createQuietServer(runner);
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '안녕' }),
    });

    const events = parseSseEvents(res.body);
    assert.equal(events[0]?.event, 'error');
    assert.deepEqual(events[0]?.data, { message: 'LLM 호출 실패' });
  });

  it('응답이 지연되면 status 이벤트를 먼저 전송한다', async () => {
    const runner: ChatRunner = {
      async runTurn() {
        await new Promise((resolve) => setTimeout(resolve, 35));
        return '지연 후 정상 응답입니다.';
      },
    };

    const server = createQuietServer(runner, { slowNoticeMs: 10, timeoutMs: 200 });
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '안녕' }),
    });

    const events = parseSseEvents(res.body);
    assert.equal(events[0]?.event, 'status');
    assert.equal(events[1]?.event, 'message');
    assert.equal(events[2]?.event, 'done');

    const metricsRes = await dispatchRequest(server, { method: 'GET', url: '/metrics' });
    assert.match(metricsRes.body, /agent_slow_notices_total 1/);
  });

  it('타임아웃을 초과하면 signal을 abort하고 error SSE 이벤트를 전송한다', async () => {
    let aborted = false;
    const runner: ChatRunner = {
      async runTurn(_sessionId, _message, _onEvent, signal) {
        return new Promise<string>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(signal.reason);
          });
        });
      },
    };

    const { logger } = createTestLogger();
    const server = createAgentServer(runner, { slowNoticeMs: 100, timeoutMs: 25, logger });
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '안녕' }),
    });

    assert.equal(aborted, true);
    const events = parseSseEvents(res.body);
    assert.equal(events[0]?.event, 'error');
    const errorPayload = events[0]?.data as { message?: string } | undefined;
    assert.match(errorPayload?.message ?? '', /초과/);

    const metricsRes = await dispatchRequest(server, { method: 'GET', url: '/metrics' });
    assert.match(metricsRes.body, /agent_timeouts_total 1/);
    assert.match(metricsRes.body, /agent_chat_requests_total\{status="timeout"\} 1/);
    assert.match(metricsRes.body, /agent_active_sse_connections 0/);
  });

  it('GET /metrics는 Tool·가드레일·채팅 메트릭을 Prometheus 포맷으로 노출하고 X-Request-Id를 전파한다', async () => {
    const runner: ChatRunner = {
      async runTurn(_sessionId, _message, onEvent) {
        onEvent({ type: 'tool_start', toolName: 'search_places', args: { city: '오사카' } });
        onEvent({ type: 'tool_end', toolName: 'search_places', isError: false, durationMs: 35 });
        return '저는 Google의 Gemini 기반 모델입니다.';
      },
    };

    const { logger, readRecords } = createTestLogger();
    const metrics = createAgentMetrics({ includeDefaultMetrics: false });
    const server = createAgentServer(runner, { logger, metrics });

    const chatRes = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      headers: { 'x-request-id': 'nginx-trace-777' },
      body: JSON.stringify({ sessionId: 'osaka-obs', message: '오사카 맛집' }),
    });

    assert.equal(chatRes.headers['x-request-id'], 'nginx-trace-777');

    const metricsRes = await dispatchRequest(server, { method: 'GET', url: '/metrics' });
    assert.equal(metricsRes.statusCode, 200);
    assert.match(metricsRes.headers['content-type'] ?? '', /text\/plain/);
    assert.match(metricsRes.body, /agent_chat_requests_total\{status="ok"\} 1/);
    assert.match(
      metricsRes.body,
      /agent_tool_calls_total\{tool_name="search_places",status="ok"\} 1/,
    );
    assert.match(metricsRes.body, /agent_guardrail_triggers_total 1/);
    assert.match(metricsRes.body, /agent_active_sse_connections 0/);

    const records = readRecords();
    const endLog = records.find((r) => r.event === 'chat_end');
    assert.ok(endLog);
    assert.equal(endLog.service, 'agent');
    assert.equal(endLog.requestId, 'nginx-trace-777');
    assert.equal(endLog.sessionId, 'osaka-obs');
    assert.equal(endLog.guardrailBlocked, true);
  });
});

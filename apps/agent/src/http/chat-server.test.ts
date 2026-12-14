import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';

import { createAgentServer } from './chat-server.ts';

import type { IncomingMessage, Server, ServerResponse } from 'node:http';

import type { ChatRunner } from './chat-server.ts';

type CapturedResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
};

async function dispatchRequest(
  server: Server,
  options: { method: string; url: string; body?: string },
): Promise<CapturedResponse> {
  const req = Readable.from(options.body ? [options.body] : []) as unknown as IncomingMessage;
  req.method = options.method;
  req.url = options.url;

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

describe('createAgentServer (HTTP + SSE)', () => {
  const noopRunner: ChatRunner = {
    async runTurn() {
      return 'ok';
    },
  };

  it('GET /health는 200 상태와 서비스 정보를 반환한다', async () => {
    const server = createAgentServer(noopRunner);
    const res = await dispatchRequest(server, { method: 'GET', url: '/health' });

    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body), { status: 'ok', service: 'tripmate-agent' });
  });

  it('POST /chat에서 필수 필드가 비어 있으면 400을 반환한다', async () => {
    const server = createAgentServer(noopRunner);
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

    const server = createAgentServer(runner);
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

    const server = createAgentServer(runner);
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

    const server = createAgentServer(runner);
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

    const server = createAgentServer(runner, { slowNoticeMs: 10, timeoutMs: 200 });
    const res = await dispatchRequest(server, {
      method: 'POST',
      url: '/chat',
      body: JSON.stringify({ sessionId: 'osaka-1', message: '안녕' }),
    });

    const events = parseSseEvents(res.body);
    assert.equal(events[0]?.event, 'status');
    assert.equal(events[1]?.event, 'message');
    assert.equal(events[2]?.event, 'done');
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

    const server = createAgentServer(runner, { slowNoticeMs: 100, timeoutMs: 25 });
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
  });
});

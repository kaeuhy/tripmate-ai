import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { describe, it } from 'node:test';

import { createAppLogger, resolveRequestId } from '../dist/logger.js';

function createMemorySink() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString('utf8'));
      callback();
    },
  });

  return {
    stream,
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

describe('@tripmate/shared/logger', () => {
  it('service·문자열 level·ISO 타임스탬프·상관 ID가 포함된 JSON 로그를 출력한다', () => {
    const sink = createMemorySink();
    const logger = createAppLogger({ service: 'api', destination: sink.stream });

    logger.info({ requestId: 'req-123', latencyMs: 42 }, 'HTTP request completed');

    const [record] = sink.readRecords();
    assert.ok(record);
    assert.equal(record.service, 'api');
    assert.equal(record.level, 'info');
    assert.equal(record.requestId, 'req-123');
    assert.equal(record.latencyMs, 42);
    assert.equal(record.msg, 'HTTP request completed');
    assert.equal(typeof record.time, 'string');
    assert.ok(!Number.isNaN(Date.parse(String(record.time))));
  });

  it('인증 헤더·쿠키·비밀번호·API 키 같은 민감 필드를 [Redacted]로 마스킹한다', () => {
    const sink = createMemorySink();
    const logger = createAppLogger({ service: 'agent', destination: sink.stream });

    logger.warn(
      {
        password: 'plain-password',
        apiKey: 'AIza-secret-key',
        req: {
          headers: {
            authorization: 'Bearer jwt-token-value',
            cookie: 'refresh_token=super-secret',
            'x-request-id': 'req-safe',
          },
        },
        user: {
          token: 'nested-token',
          name: 'eunhyeon',
        },
      },
      'Sensitive payload check',
    );

    const [record] = sink.readRecords();
    assert.ok(record);
    assert.equal(record.level, 'warn');
    assert.equal(record.password, '[Redacted]');
    assert.equal(record.apiKey, '[Redacted]');

    const req = record.req as { headers: Record<string, unknown> };
    assert.equal(req.headers.authorization, '[Redacted]');
    assert.equal(req.headers.cookie, '[Redacted]');
    assert.equal(req.headers['x-request-id'], 'req-safe');

    const user = record.user as Record<string, unknown>;
    assert.equal(user.token, '[Redacted]');
    assert.equal(user.name, 'eunhyeon');
  });

  it('resolveRequestId는 유효한 헤더를 유지하고 없거나 잘못된 값이면 UUID를 생성한다', () => {
    assert.equal(resolveRequestId('nginx-req-001'), 'nginx-req-001');
    assert.equal(resolveRequestId(['first-id', 'second-id']), 'first-id');

    const generatedFromEmpty = resolveRequestId('   ');
    assert.match(generatedFromEmpty, /^[0-9a-f-]{36}$/);

    const generatedFromNewline = resolveRequestId('bad\nid');
    assert.match(generatedFromNewline, /^[0-9a-f-]{36}$/);
  });
});

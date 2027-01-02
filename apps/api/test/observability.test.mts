import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';

import { createHttpObservabilityMiddleware } from '../dist/observability/http-observability.middleware.js';
import { MetricsService } from '../dist/observability/metrics.service.js';

import type { Request, Response } from 'express';

import type { AppLoggerService } from '../dist/observability/app-logger.service.js';

function createStubLogger() {
  const entries: Array<{ level: string; payload: Record<string, unknown>; message: string }> = [];
  const logger = {
    info(payload: Record<string, unknown>, message: string) {
      entries.push({ level: 'info', payload, message });
    },
    warnStructured(payload: Record<string, unknown>, message: string) {
      entries.push({ level: 'warn', payload, message });
    },
    errorStructured(payload: Record<string, unknown>, message: string) {
      entries.push({ level: 'error', payload, message });
    },
  } as unknown as AppLoggerService;

  return { logger, entries };
}

function runMiddleware(
  middleware: ReturnType<typeof createHttpObservabilityMiddleware>,
  options: {
    method: string;
    path: string;
    originalUrl?: string;
    routePath?: string;
    statusCode: number;
    requestId?: string;
  },
) {
  const headers: Record<string, string> = {};
  const req = {
    method: options.method,
    path: options.path,
    originalUrl: options.originalUrl ?? options.path,
    baseUrl: '',
    headers: options.requestId ? { 'x-request-id': options.requestId } : {},
    route: options.routePath ? { path: options.routePath } : undefined,
  } as unknown as Request & { requestId?: string };

  const res = Object.assign(new EventEmitter(), {
    statusCode: options.statusCode,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
  }) as unknown as Response;

  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  res.emit('finish');

  return { req, headers, nextCalled };
}

describe('apps/api observability middleware & metrics', () => {
  it('정규화된 route 라벨로 메트릭을 기록하고 X-Request-Id를 전파한다', async () => {
    const { logger, entries } = createStubLogger();
    const metrics = new MetricsService();
    const middleware = createHttpObservabilityMiddleware(logger, metrics);

    const { req, headers, nextCalled } = runMiddleware(middleware, {
      method: 'GET',
      path: '/trips/osaka-secret-999',
      originalUrl: '/trips/osaka-secret-999?code=oauth-secret-code',
      routePath: '/trips/:tripId',
      statusCode: 200,
      requestId: 'nginx-req-abc',
    });

    assert.equal(nextCalled, true);
    assert.equal(req.requestId, 'nginx-req-abc');
    assert.equal(headers['x-request-id'], 'nginx-req-abc');

    const output = await metrics.getMetrics();
    assert.match(
      output,
      /http_requests_total\{method="GET",route="\/trips\/:tripId",status_code="200"\} 1/,
    );
    assert.doesNotMatch(output, /osaka-secret-999/);

    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.level, 'info');
    assert.equal(entries[0]?.payload.requestId, 'nginx-req-abc');
    assert.equal(entries[0]?.payload.route, '/trips/:tripId');
    assert.equal(entries[0]?.payload.path, '/trips/osaka-secret-999');
  });

  it('매칭되지 않은 404 경로는 unmatched로 정규화하고 /metrics·/health는 제외한다', async () => {
    const { logger, entries } = createStubLogger();
    const metrics = new MetricsService();
    const middleware = createHttpObservabilityMiddleware(logger, metrics);

    runMiddleware(middleware, {
      method: 'GET',
      path: '/wp-admin/random-scan-1234',
      statusCode: 404,
    });
    runMiddleware(middleware, {
      method: 'GET',
      path: '/metrics',
      routePath: '/metrics',
      statusCode: 200,
    });
    runMiddleware(middleware, {
      method: 'GET',
      path: '/health',
      routePath: '/health',
      statusCode: 200,
    });

    const output = await metrics.getMetrics();
    assert.match(
      output,
      /http_requests_total\{method="GET",route="unmatched",status_code="404"\} 1/,
    );
    assert.doesNotMatch(output, /wp-admin/);
    assert.doesNotMatch(output, /route="\/metrics"/);
    assert.doesNotMatch(output, /route="\/health"/);

    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.level, 'warn');
  });
});

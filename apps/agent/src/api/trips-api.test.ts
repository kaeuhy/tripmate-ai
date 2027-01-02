import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { AxiosError } from 'axios';

import { runWithRequestId } from '../observability/request-context.ts';

import { TripApiError, tripApiClient } from './client.ts';
import { addScheduleItem, getTripPlan, removeScheduleItem, setTripBudget } from './trips-api.ts';

import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';

const originalAdapter = tripApiClient.defaults.adapter;
const originalApiUrl = process.env.TRIPMATE_API_URL;

beforeEach(() => {
  process.env.TRIPMATE_API_URL = 'http://localhost:3000';
});

afterEach(() => {
  tripApiClient.defaults.adapter = originalAdapter;
  if (originalApiUrl === undefined) {
    delete process.env.TRIPMATE_API_URL;
  } else {
    process.env.TRIPMATE_API_URL = originalApiUrl;
  }
});

function setMockAdapter(adapter: AxiosAdapter): void {
  tripApiClient.defaults.adapter = adapter;
}

describe('trips-api & client', () => {
  it('GET /trips/:tripId로 여행 계획을 조회하고 trailing slash를 정리한다', async () => {
    process.env.TRIPMATE_API_URL = 'http://localhost:3100/';
    let capturedConfig: InternalAxiosRequestConfig | undefined;

    setMockAdapter(async (config) => {
      capturedConfig = config;
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          tripId: 'osaka-1',
          destination: '오사카',
          budgetKrw: 500_000,
          items: [],
          updatedAt: '2026-12-13T00:00:00.000Z',
          totalCostKrw: 0,
          remainingBudgetKrw: 500_000,
        },
      };
    });

    const plan = await getTripPlan('osaka-1');
    assert.equal(capturedConfig?.baseURL, 'http://localhost:3100');
    assert.equal(capturedConfig?.url, '/trips/osaka-1');
    assert.equal(plan.destination, '오사카');
    assert.equal(plan.remainingBudgetKrw, 500_000);
  });

  it('PUT /trips/:tripId/budget로 목적지와 예산을 저장한다', async () => {
    let capturedMethod = '';
    let capturedBody = '';

    setMockAdapter(async (config) => {
      capturedMethod = (config.method ?? '').toUpperCase();
      capturedBody = String(config.data ?? '');
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          tripId: 'osaka-1',
          destination: '오사카',
          budgetKrw: 300_000,
          items: [],
          updatedAt: '2026-12-13T00:00:00.000Z',
          totalCostKrw: 0,
          remainingBudgetKrw: 300_000,
        },
      };
    });

    const plan = await setTripBudget('osaka-1', '오사카', 300_000);
    assert.equal(capturedMethod, 'PUT');
    assert.deepEqual(JSON.parse(capturedBody), { destination: '오사카', budgetKrw: 300_000 });
    assert.equal(plan.budgetKrw, 300_000);
  });

  it('POST /trips/:tripId/items로 일정을 추가한다', async () => {
    setMockAdapter(async (config) => ({
      status: 201,
      statusText: 'Created',
      headers: {},
      config,
      data: {
        addedItem: {
          id: 'item-1',
          day: 1,
          timeSlot: 'dinner',
          title: '이치란 도톤보리점',
          area: '난바/도톤보리',
          estimatedCostKrw: 18_000,
        },
        plan: {
          tripId: 'osaka-1',
          destination: '오사카',
          budgetKrw: 300_000,
          items: [],
          updatedAt: '2026-12-13T00:00:00.000Z',
          totalCostKrw: 18_000,
          remainingBudgetKrw: 282_000,
        },
      },
    }));

    const result = await addScheduleItem('osaka-1', {
      day: 1,
      timeSlot: 'dinner',
      title: '이치란 도톤보리점',
      area: '난바/도톤보리',
      estimatedCostKrw: 18_000,
    });
    assert.equal(result.addedItem.id, 'item-1');
    assert.equal(result.plan.totalCostKrw, 18_000);
  });

  it('404 응답 시 인터셉터가 NestJS 에러 메시지를 TripApiError로 정규화한다', async () => {
    setMockAdapter(async (config) => {
      throw new AxiosError('Request failed with status code 404', 'ERR_BAD_REQUEST', config, null, {
        status: 404,
        statusText: 'Not Found',
        headers: {},
        config,
        data: {
          statusCode: 404,
          message: '일정 항목(missing-id)을 찾을 수 없습니다.',
          path: '/trips/osaka-1/items/missing-id',
          timestamp: '2026-12-13T00:00:00.000Z',
        },
      });
    });

    await assert.rejects(
      () => removeScheduleItem('osaka-1', 'missing-id'),
      (error: unknown) => {
        assert.ok(error instanceof TripApiError);
        assert.equal(error.code, 'HTTP_ERROR');
        assert.equal(error.statusCode, 404);
        assert.equal(error.retryable, false);
        assert.match(error.message, /missing-id/);
        return true;
      },
    );
  });

  it('TRIPMATE_API_URL이 없으면 CONFIG_ERROR를 반환한다', async () => {
    delete process.env.TRIPMATE_API_URL;

    await assert.rejects(
      () => getTripPlan('osaka-1'),
      (error: unknown) => {
        assert.ok(error instanceof TripApiError);
        assert.equal(error.code, 'CONFIG_ERROR');
        assert.equal(error.retryable, false);
        return true;
      },
    );
  });

  it('타임아웃 시 TIMEOUT 에러를 반환한다', async () => {
    setMockAdapter(async (config) => {
      throw new AxiosError('timeout of 5000ms exceeded', 'ECONNABORTED', config);
    });

    await assert.rejects(
      () => getTripPlan('osaka-1'),
      (error: unknown) => {
        assert.ok(error instanceof TripApiError);
        assert.equal(error.code, 'TIMEOUT');
        assert.equal(error.retryable, false);
        return true;
      },
    );
  });

  it('runWithRequestId 컨텍스트 안에서는 API 요청에 X-Request-Id 헤더를 자동 전파한다', async () => {
    let capturedHeader: unknown;

    setMockAdapter(async (config) => {
      capturedHeader = config.headers.get('X-Request-Id');
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          tripId: 'osaka-1',
          destination: '오사카',
          budgetKrw: 500_000,
          items: [],
          updatedAt: '2026-12-13T00:00:00.000Z',
          totalCostKrw: 0,
          remainingBudgetKrw: 500_000,
        },
      };
    });

    await runWithRequestId('client-trace-999', () => getTripPlan('osaka-1'));
    assert.equal(capturedHeader, 'client-trace-999');
  });

  it('네트워크 연결 실패 시 NETWORK_ERROR를 반환한다', async () => {
    setMockAdapter(async (config) => {
      throw new AxiosError('connect ECONNREFUSED', 'ECONNREFUSED', config);
    });

    await assert.rejects(
      () => getTripPlan('osaka-1'),
      (error: unknown) => {
        assert.ok(error instanceof TripApiError);
        assert.equal(error.code, 'NETWORK_ERROR');
        assert.equal(error.retryable, false);
        return true;
      },
    );
  });
});

import { create, isAxiosError } from 'axios';

import { getCurrentRequestId } from '../observability/request-context.ts';

export type TripApiErrorCode = 'CONFIG_ERROR' | 'HTTP_ERROR' | 'NETWORK_ERROR' | 'TIMEOUT';

export class TripApiError extends Error {
  readonly code: TripApiErrorCode;
  readonly statusCode: number | null;
  readonly retryable: boolean;

  constructor(options: {
    message: string;
    code: TripApiErrorCode;
    statusCode?: number | null;
    retryable: boolean;
  }) {
    super(options.message);
    this.name = 'TripApiError';
    this.code = options.code;
    this.statusCode = options.statusCode ?? null;
    this.retryable = options.retryable;
  }
}

const REQUEST_TIMEOUT_MS = 5_000;

function getApiBaseUrl(): string {
  const raw = process.env.TRIPMATE_API_URL?.trim();
  if (!raw) {
    throw new TripApiError({
      code: 'CONFIG_ERROR',
      message:
        'TRIPMATE_API_URL 환경변수가 설정되지 않았습니다. apps/agent/.env 파일을 확인해주세요.',
      retryable: false,
    });
  }
  return raw.replace(/\/+$/, '');
}

function extractErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object' && 'message' in data) {
    const message = (data as { message?: unknown }).message;
    if (Array.isArray(message)) return message.map(String).join(', ');
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return `API 요청이 실패했습니다 (HTTP ${status})`;
}

// NestJS API 전용 공용 Axios 클라이언트 (baseURL 동적 주입 + 에러를 TripApiError로 정규화)
export const tripApiClient = create({
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

tripApiClient.interceptors.request.use((config) => {
  config.baseURL = getApiBaseUrl();
  const requestId = getCurrentRequestId();
  if (requestId && !config.headers.has('X-Request-Id')) {
    config.headers.set('X-Request-Id', requestId);
  }
  return config;
});

tripApiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (error instanceof TripApiError) {
      return Promise.reject(error);
    }

    if (isAxiosError(error)) {
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        return Promise.reject(
          new TripApiError({
            code: 'TIMEOUT',
            message: `TripMate API 응답 시간이 초과되었습니다 (${REQUEST_TIMEOUT_MS}ms).`,
            retryable: false,
          }),
        );
      }

      if (error.response) {
        const { status, data } = error.response;
        return Promise.reject(
          new TripApiError({
            code: 'HTTP_ERROR',
            statusCode: status,
            message: extractErrorMessage(data, status),
            retryable: status >= 500,
          }),
        );
      }

      return Promise.reject(
        new TripApiError({
          code: 'NETWORK_ERROR',
          message: `TripMate API 서버(${error.config?.baseURL ?? ''})에 연결할 수 없습니다. API 서버 실행 상태를 확인해주세요.`,
          retryable: false,
        }),
      );
    }

    return Promise.reject(error);
  },
);

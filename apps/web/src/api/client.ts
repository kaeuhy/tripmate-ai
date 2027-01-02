import { create, isAxiosError } from 'axios';

import { createClientRequestId } from '@/lib/request-id';

function extractErrorMessage(data: unknown, status?: number): string {
  if (data && typeof data === 'object' && 'message' in data) {
    const message = (data as { message?: unknown }).message;
    if (Array.isArray(message)) return message.map(String).join(', ');
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return status ? `요청이 실패했습니다 (HTTP ${status})` : 'API 서버에 연결할 수 없습니다.';
}

// NestJS 백엔드(/api) 전용 공용 Axios 클라이언트
// 개발 시 Vite 프록시(/api -> :3000), 배포 시 Nginx(/api -> api 컨테이너)로 동일하게 동작
export const apiClient = create({
  baseURL: '/api',
  timeout: 10_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (!config.headers.has('X-Request-Id')) {
    config.headers.set('X-Request-Id', createClientRequestId());
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isAxiosError(error)) {
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        return Promise.reject(new Error('API 응답 시간이 초과되었습니다.'));
      }
      const message = extractErrorMessage(error.response?.data, error.response?.status);
      return Promise.reject(new Error(message));
    }
    return Promise.reject(error);
  },
);

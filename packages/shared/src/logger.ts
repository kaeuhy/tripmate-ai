import { randomUUID } from 'node:crypto';

import pino from 'pino';

import type { DestinationStream, Logger, LoggerOptions } from 'pino';

export type AppLogger = Logger;

export const REQUEST_ID_HEADER = 'x-request-id';

// Loki JSON 로그 수집 시 인증 토큰·비밀번호·API 키 유출을 원천 차단하는 기본 마스킹 경로
export const DEFAULT_REDACT_PATHS: readonly string[] = [
  'authorization',
  'cookie',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'apiKey',
  'secret',
  'GEMINI_API_KEY',
  'LLM_API_KEY',
  'DB_PASSWORD',
  '*.authorization',
  '*.cookie',
  '*.password',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.apiKey',
  '*.secret',
  'req.headers.authorization',
  'req.headers.cookie',
  'headers.authorization',
  'headers.cookie',
  'res.headers["set-cookie"]',
];

export type CreateAppLoggerOptions = {
  service: string;
  level?: string;
  redact?: string[];
  destination?: DestinationStream;
};

const MAX_REQUEST_ID_LENGTH = 128;

// Nginx가 전달한 X-Request-Id를 우선 재사용하고, 없거나 비정상 값이면 새 UUID를 생성
export function resolveRequestId(rawHeader?: string | string[]): string {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const trimmed = candidate?.trim();

  if (trimmed && trimmed.length <= MAX_REQUEST_ID_LENGTH && /^[\x21-\x7e]+$/.test(trimmed)) {
    return trimmed;
  }

  return randomUUID();
}

// 백엔드 서비스(api · agent) 공용 JSON 구조화 로거 팩토리 (브라우저 번들과 분리된 subpath export)
export function createAppLogger(options: CreateAppLoggerOptions): AppLogger {
  const redactPaths = [...DEFAULT_REDACT_PATHS, ...(options.redact ?? [])];

  const pinoOptions: LoggerOptions = {
    level: options.level ?? process.env.LOG_LEVEL ?? 'info',
    base: { service: options.service },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      // Loki 저카디널리티 level 라벨 추출을 위해 숫자(30) 대신 문자열("info")로 직렬화
      level: (label) => ({ level: label }),
    },
    redact: {
      paths: redactPaths,
      censor: '[Redacted]',
    },
  };

  return options.destination ? pino(pinoOptions, options.destination) : pino(pinoOptions);
}

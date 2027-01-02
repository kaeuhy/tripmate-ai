import { REQUEST_ID_HEADER, resolveRequestId } from '@tripmate/shared/logger';

import type { NextFunction, Request, Response } from 'express';

import type { AppLoggerService } from './app-logger.service';
import type { MetricsService } from './metrics.service';

export type RequestWithObservability = Request & {
  requestId?: string;
};

// 동적 ID(/trips/osaka-1) 대신 매칭된 라우트 패턴(/trips/:tripId)만 메트릭 라벨로 사용
function resolveNormalizedRoute(req: Request): string {
  const routePath = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof routePath === 'string') {
    return `${req.baseUrl ?? ''}${routePath}`;
  }
  return 'unmatched';
}

const INTERNAL_OBSERVABILITY_PATHS = new Set(['/metrics', '/health']);

// 전 요청에 X-Request-Id를 부여하고 응답 완료 시 JSON 로그 + Prometheus 메트릭 기록
export function createHttpObservabilityMiddleware(
  logger: AppLoggerService,
  metrics: MetricsService,
) {
  return (req: RequestWithObservability, res: Response, next: NextFunction): void => {
    const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startNs = process.hrtime.bigint();

    res.on('finish', () => {
      // Prometheus 스크랩(/metrics)과 컨테이너 헬스체크(/health)는 트래픽 지표·로그 노이즈에서 제외
      if (INTERNAL_OBSERVABILITY_PATHS.has(req.path)) {
        return;
      }

      const durationSeconds = Number(process.hrtime.bigint() - startNs) / 1e9;
      const latencyMs = Math.round(durationSeconds * 1000 * 100) / 100;
      const route = resolveNormalizedRoute(req);
      const statusCode = res.statusCode;

      metrics.recordHttpRequest({
        method: req.method,
        route,
        statusCode,
        durationSeconds,
      });

      const logPayload = {
        requestId,
        method: req.method,
        route,
        // 쿼리스트링(OAuth code/state 등)이 Loki 로그에 남지 않도록 path만 기록
        path: req.path,
        statusCode,
        latencyMs,
      };

      if (statusCode >= 500) {
        logger.errorStructured(logPayload, 'HTTP request failed');
      } else if (statusCode >= 400) {
        logger.warnStructured(logPayload, 'HTTP request client error');
      } else {
        logger.info(logPayload, 'HTTP request completed');
      }
    });

    next();
  };
}

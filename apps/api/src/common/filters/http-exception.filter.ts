import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { Response } from 'express';

import { AppLoggerService } from '../../observability/app-logger.service';

import type { RequestWithObservability } from '../../observability/http-observability.middleware';

// 모든 HttpException을 일관된 JSON 포맷으로 반환하고 상관 ID와 함께 구조화 로깅
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger?: AppLoggerService) {}

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithObservability>();
    const statusCode = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : ((exceptionResponse as { message?: string | string[] }).message ?? exception.message);

    const logPayload = {
      requestId: request.requestId,
      method: request.method,
      path: request.path,
      statusCode,
      errorMessage: message,
    };

    if (statusCode >= 500) {
      this.logger?.errorStructured(logPayload, 'HttpException caught');
    } else {
      this.logger?.warnStructured(logPayload, 'HttpException caught');
    }

    response.status(statusCode).json({
      statusCode,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}

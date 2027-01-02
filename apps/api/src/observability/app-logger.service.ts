import { Injectable, LoggerService } from '@nestjs/common';

import { createAppLogger } from '@tripmate/shared/logger';

import type { AppLogger } from '@tripmate/shared/logger';

// NestJS 내부 로그와 앱 구조화 로그를 단일 pino JSON 출력으로 통합 (nestjs-pino 미사용)
@Injectable()
export class AppLoggerService implements LoggerService {
  private readonly logger: AppLogger;

  constructor() {
    this.logger = createAppLogger({ service: 'api' });
  }

  info(bindings: Record<string, unknown>, message: string): void {
    this.logger.info(bindings, message);
  }

  warnStructured(bindings: Record<string, unknown>, message: string): void {
    this.logger.warn(bindings, message);
  }

  errorStructured(bindings: Record<string, unknown>, message: string): void {
    this.logger.error(bindings, message);
  }

  log(message: unknown, context?: string): void {
    this.logger.info(context ? { context } : {}, String(message));
  }

  error(message: unknown, stackOrContext?: string, context?: string): void {
    if (context) {
      this.logger.error({ context, stack: stackOrContext }, String(message));
      return;
    }
    this.logger.error(stackOrContext ? { context: stackOrContext } : {}, String(message));
  }

  warn(message: unknown, context?: string): void {
    this.logger.warn(context ? { context } : {}, String(message));
  }

  debug(message: unknown, context?: string): void {
    this.logger.debug(context ? { context } : {}, String(message));
  }

  verbose(message: unknown, context?: string): void {
    this.logger.trace(context ? { context } : {}, String(message));
  }
}

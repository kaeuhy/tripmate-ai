import 'reflect-metadata';

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AppLoggerService } from './observability/app-logger.service';
import { createHttpObservabilityMiddleware } from './observability/http-observability.middleware';
import { MetricsService } from './observability/metrics.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(AppLoggerService);
  const metrics = app.get(MetricsService);
  app.useLogger(logger);

  app.enableCors();
  app.use(createHttpObservabilityMiddleware(logger, metrics));

  // 전역 DTO 검증 파이프 (허용되지 않은 필드 차단 + 요청 JSON을 DTO 인스턴스로 자동 변환)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // 전역 예외 필터 (400/404 등 HttpException을 통일된 JSON 포맷으로 반환)
  app.useGlobalFilters(new HttpExceptionFilter(logger));

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  logger.info({ port }, 'TripMate API server listening');
}

void bootstrap();

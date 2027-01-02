import { Global, Module } from '@nestjs/common';

import { AppLoggerService } from './app-logger.service';
import { MetricsService } from './metrics.service';
import { ObservabilityController } from './observability.controller';

@Global()
@Module({
  controllers: [ObservabilityController],
  providers: [AppLoggerService, MetricsService],
  exports: [AppLoggerService, MetricsService],
})
export class ObservabilityModule {}

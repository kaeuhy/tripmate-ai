import { Controller, Get, Header, Res } from '@nestjs/common';
import { Response } from 'express';

import { MetricsService } from './metrics.service';

// 컨테이너 헬스체크(/health)와 VPC 내부 Prometheus Pull 스크랩(/metrics) 엔드포인트
@Controller()
export class ObservabilityController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('health')
  getHealth() {
    return { status: 'ok', service: 'tripmate-api' };
  }

  @Get('metrics')
  @Header('Cache-Control', 'no-store')
  async getMetrics(@Res() res: Response): Promise<void> {
    const payload = await this.metricsService.getMetrics();
    res.setHeader('Content-Type', this.metricsService.contentType);
    res.send(payload);
  }
}

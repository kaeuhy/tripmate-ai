import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ObservabilityModule } from './observability/observability.module';
import { ScheduleItemEntity } from './trips/entities/schedule-item.entity';
import { TripEntity } from './trips/entities/trip.entity';
import { TripsModule } from './trips/trips.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ObservabilityModule,
    // PostgreSQL 연결 설정 (개발 환경 편의를 위해 synchronize 활성화 — 운영에선 마이그레이션 사용)
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST', 'localhost'),
        port: Number(config.get<string>('DB_PORT', '5432')),
        username: config.get<string>('DB_USER', 'tripmate'),
        password: config.get<string>('DB_PASSWORD', 'tripmate_dev_password'),
        database: config.get<string>('DB_NAME', 'tripmate'),
        entities: [TripEntity, ScheduleItemEntity],
        synchronize: true,
      }),
    }),
    TripsModule,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { TripsController } from './controllers/trips.controller';
import { ScheduleItemEntity } from './entities/schedule-item.entity';
import { TripEntity } from './entities/trip.entity';
import { TripsRepository } from './repositories/trips.repository';
import { TripsService } from './services/trips.service';

@Module({
  imports: [TypeOrmModule.forFeature([TripEntity, ScheduleItemEntity])],
  controllers: [TripsController],
  providers: [TripsService, TripsRepository],
})
export class TripsModule {}

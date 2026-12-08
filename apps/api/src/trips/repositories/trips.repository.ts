import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { CreateScheduleItemDto } from '../dto/create-schedule-item.dto';
import { SetBudgetDto } from '../dto/set-budget.dto';
import { ScheduleItemEntity } from '../entities/schedule-item.entity';
import { TripEntity } from '../entities/trip.entity';

// DB 쿼리만 전담하는 Repository 레이어 (Service에서 TypeORM 세부 구현을 분리)
@Injectable()
export class TripsRepository {
  constructor(
    @InjectRepository(TripEntity)
    private readonly tripRepo: Repository<TripEntity>,
    @InjectRepository(ScheduleItemEntity)
    private readonly itemRepo: Repository<ScheduleItemEntity>,
  ) {}

  async findTripWithItems(tripId: string): Promise<TripEntity | null> {
    return this.tripRepo.findOne({
      where: { tripId },
      relations: { items: true },
      order: { items: { day: 'ASC' } },
    });
  }

  async ensureTripExists(tripId: string): Promise<TripEntity> {
    const existing = await this.tripRepo.findOne({ where: { tripId } });
    if (existing) return existing;

    const created = this.tripRepo.create({
      tripId,
      destination: '미정',
      budgetKrw: null,
    });
    return this.tripRepo.save(created);
  }

  async upsertBudget(tripId: string, dto: SetBudgetDto): Promise<TripEntity> {
    const trip = await this.ensureTripExists(tripId);
    trip.destination = dto.destination;
    trip.budgetKrw = dto.budgetKrw;
    return this.tripRepo.save(trip);
  }

  async createScheduleItem(
    tripId: string,
    dto: CreateScheduleItemDto,
  ): Promise<ScheduleItemEntity> {
    await this.ensureTripExists(tripId);
    const entity = this.itemRepo.create({
      tripId,
      day: dto.day,
      timeSlot: dto.timeSlot,
      title: dto.title,
      area: dto.area,
      estimatedCostKrw: dto.estimatedCostKrw,
      notes: dto.notes ?? null,
    });
    return this.itemRepo.save(entity);
  }

  async deleteScheduleItem(tripId: string, itemId: string): Promise<boolean> {
    const result = await this.itemRepo.delete({ id: itemId, tripId });
    return (result.affected ?? 0) > 0;
  }
}

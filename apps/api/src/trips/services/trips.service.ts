import { Injectable, NotFoundException } from '@nestjs/common';

import { ScheduleItem, TripPlanSummary } from '@tripmate/shared';

import { CreateScheduleItemDto } from '../dto/create-schedule-item.dto';
import { SetBudgetDto } from '../dto/set-budget.dto';
import { ScheduleItemEntity } from '../entities/schedule-item.entity';
import { TripEntity } from '../entities/trip.entity';
import { TripsRepository } from '../repositories/trips.repository';

// 여행 도메인 비즈니스 로직 (예산 집계·엔티티→응답 매핑·예외 처리)
@Injectable()
export class TripsService {
  constructor(private readonly tripsRepository: TripsRepository) {}

  async getTripPlan(tripId: string): Promise<TripPlanSummary> {
    const trip = await this.tripsRepository.findTripWithItems(tripId);
    if (!trip) {
      return {
        tripId,
        destination: '미정',
        budgetKrw: null,
        items: [],
        updatedAt: new Date().toISOString(),
        totalCostKrw: 0,
        remainingBudgetKrw: null,
      };
    }
    return this.toSummary(trip);
  }

  async setTripBudget(tripId: string, dto: SetBudgetDto): Promise<TripPlanSummary> {
    await this.tripsRepository.upsertBudget(tripId, dto);
    return this.getTripPlan(tripId);
  }

  async addScheduleItem(
    tripId: string,
    dto: CreateScheduleItemDto,
  ): Promise<{ plan: TripPlanSummary; addedItem: ScheduleItem }> {
    const saved = await this.tripsRepository.createScheduleItem(tripId, dto);
    const plan = await this.getTripPlan(tripId);
    return {
      plan,
      addedItem: this.toScheduleItem(saved),
    };
  }

  async removeScheduleItem(tripId: string, itemId: string): Promise<TripPlanSummary> {
    const deleted = await this.tripsRepository.deleteScheduleItem(tripId, itemId);
    if (!deleted) {
      throw new NotFoundException(`일정 항목(${itemId})을 찾을 수 없습니다.`);
    }
    return this.getTripPlan(tripId);
  }

  private toScheduleItem(entity: ScheduleItemEntity): ScheduleItem {
    return {
      id: entity.id,
      day: entity.day,
      timeSlot: entity.timeSlot,
      title: entity.title,
      area: entity.area,
      estimatedCostKrw: entity.estimatedCostKrw,
      ...(entity.notes ? { notes: entity.notes } : {}),
    };
  }

  private toSummary(trip: TripEntity): TripPlanSummary {
    const items = (trip.items ?? []).map((item) => this.toScheduleItem(item));
    const totalCostKrw = items.reduce((sum, item) => sum + item.estimatedCostKrw, 0);
    const remainingBudgetKrw = trip.budgetKrw === null ? null : trip.budgetKrw - totalCostKrw;

    return {
      tripId: trip.tripId,
      destination: trip.destination,
      budgetKrw: trip.budgetKrw,
      items,
      updatedAt: trip.updatedAt.toISOString(),
      totalCostKrw,
      remainingBudgetKrw,
    };
  }
}

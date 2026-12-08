import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';

import { CreateScheduleItemDto } from '../dto/create-schedule-item.dto';
import { SetBudgetDto } from '../dto/set-budget.dto';
import { TripsService } from '../services/trips.service';

// 여행·일정·예산 REST API 진입점 (ValidationPipe가 DTO를 자동 검증 후 메서드 진입)
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Get(':tripId')
  getTripPlan(@Param('tripId') tripId: string) {
    return this.tripsService.getTripPlan(tripId);
  }

  @Put(':tripId/budget')
  setTripBudget(@Param('tripId') tripId: string, @Body() dto: SetBudgetDto) {
    return this.tripsService.setTripBudget(tripId, dto);
  }

  @Post(':tripId/items')
  addScheduleItem(@Param('tripId') tripId: string, @Body() dto: CreateScheduleItemDto) {
    return this.tripsService.addScheduleItem(tripId, dto);
  }

  @Delete(':tripId/items/:itemId')
  removeScheduleItem(@Param('tripId') tripId: string, @Param('itemId') itemId: string) {
    return this.tripsService.removeScheduleItem(tripId, itemId);
  }
}

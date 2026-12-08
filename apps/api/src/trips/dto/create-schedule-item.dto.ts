import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

import { CreateScheduleItemInput, TIME_SLOTS, TimeSlot } from '@tripmate/shared';

// TIME_SLOTS 상수를 @tripmate/shared에서 공유해 agent와 동일한 enum 값 검증
export class CreateScheduleItemDto implements CreateScheduleItemInput {
  @IsInt()
  @Min(1)
  day: number;

  @IsIn(TIME_SLOTS)
  timeSlot: TimeSlot;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  area: string;

  @IsInt()
  @Min(0)
  estimatedCostKrw: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

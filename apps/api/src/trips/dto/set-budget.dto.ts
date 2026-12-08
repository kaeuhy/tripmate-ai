import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

import { SetTripBudgetInput } from '@tripmate/shared';

// @tripmate/shared 계약을 구현해 agent(Valibot)와 필드 불일치(Schema Drift) 방지
export class SetBudgetDto implements SetTripBudgetInput {
  @IsString()
  @IsNotEmpty()
  destination: string;

  @IsInt()
  @Min(10_000)
  budgetKrw: number;
}

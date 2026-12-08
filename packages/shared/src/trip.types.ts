// agent(Valibot)와 api(class-validator DTO)가 동일하게 참조하는 단일 진실 공급원(SSOT)
export const TIME_SLOTS = ['morning', 'lunch', 'afternoon', 'dinner', 'evening'] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

export type ScheduleItem = {
  id: string;
  day: number;
  timeSlot: TimeSlot;
  title: string;
  area: string;
  estimatedCostKrw: number;
  notes?: string;
};

export type TripPlan = {
  tripId: string;
  destination: string;
  budgetKrw: number | null;
  items: ScheduleItem[];
  updatedAt: string;
};

export type TripPlanSummary = TripPlan & {
  totalCostKrw: number;
  remainingBudgetKrw: number | null;
};

export type SetTripBudgetInput = {
  destination: string;
  budgetKrw: number;
};

export type CreateScheduleItemInput = Omit<ScheduleItem, 'id'>;

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type ScheduleItem = {
  id: string;
  day: number;
  timeSlot: 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';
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

const STORE_PATH = '.flue/trips.json';

function readAllTrips(): Record<string, TripPlan> {
  if (!existsSync(STORE_PATH)) return {};
  const raw = readFileSync(STORE_PATH, 'utf8');
  return JSON.parse(raw) as Record<string, TripPlan>;
}

function writeAllTrips(trips: Record<string, TripPlan>): void {
  mkdirSync(dirname(STORE_PATH), { recursive: true });
  writeFileSync(STORE_PATH, JSON.stringify(trips, null, 2), 'utf8');
}

function createEmptyPlan(tripId: string): TripPlan {
  return {
    tripId,
    destination: '미정',
    budgetKrw: null,
    items: [],
    updatedAt: new Date().toISOString(),
  };
}

// Phase 2에서 이 함수들의 내부 구현만 NestJS REST API(fetch) 호출로 교체할 예정
export function getTripPlan(tripId: string): TripPlan {
  const trips = readAllTrips();
  return trips[tripId] ?? createEmptyPlan(tripId);
}

export function setTripBudget(tripId: string, destination: string, budgetKrw: number): TripPlan {
  const trips = readAllTrips();
  const current = trips[tripId] ?? createEmptyPlan(tripId);

  const updated: TripPlan = {
    ...current,
    destination,
    budgetKrw,
    updatedAt: new Date().toISOString(),
  };

  trips[tripId] = updated;
  writeAllTrips(trips);
  return updated;
}

export function addScheduleItem(
  tripId: string,
  item: Omit<ScheduleItem, 'id'>,
): {
  plan: TripPlan;
  addedItem: ScheduleItem;
  totalCostKrw: number;
  remainingBudgetKrw: number | null;
} {
  const trips = readAllTrips();
  const current = trips[tripId] ?? createEmptyPlan(tripId);

  const addedItem: ScheduleItem = {
    ...item,
    id: `item-${Date.now()}-${current.items.length + 1}`,
  };

  const updated: TripPlan = {
    ...current,
    items: [...current.items, addedItem].toSorted((a, b) => a.day - b.day),
    updatedAt: new Date().toISOString(),
  };

  trips[tripId] = updated;
  writeAllTrips(trips);

  const totalCostKrw = updated.items.reduce((sum, entry) => sum + entry.estimatedCostKrw, 0);
  const remainingBudgetKrw = updated.budgetKrw === null ? null : updated.budgetKrw - totalCostKrw;

  return { plan: updated, addedItem, totalCostKrw, remainingBudgetKrw };
}

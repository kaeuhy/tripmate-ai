import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';

import { TimeSlot } from '@tripmate/shared';

import { TripEntity } from './trip.entity';

// 여행 일자별 일정 항목 테이블 (trips 테이블과 N:1 관계)
@Entity('schedule_items')
export class ScheduleItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'trip_id', type: 'varchar', length: 120 })
  tripId: string;

  @ManyToOne(() => TripEntity, (trip) => trip.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trip_id', referencedColumnName: 'tripId' })
  trip: TripEntity;

  @Column({ type: 'int' })
  day: number;

  @Column({ name: 'time_slot', type: 'varchar', length: 20 })
  timeSlot: TimeSlot;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 120 })
  area: string;

  @Column({ name: 'estimated_cost_krw', type: 'int' })
  estimatedCostKrw: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}

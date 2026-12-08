import { Column, Entity, OneToMany, PrimaryColumn, UpdateDateColumn } from 'typeorm';

import { ScheduleItemEntity } from './schedule-item.entity';

// 여행 세션 마스터 테이블 (Flue의 sessionId와 동일한 tripId를 PK로 사용)
@Entity('trips')
export class TripEntity {
  @PrimaryColumn({ name: 'trip_id', type: 'varchar', length: 120 })
  tripId: string;

  @Column({ type: 'varchar', length: 100, default: '미정' })
  destination: string;

  @Column({ name: 'budget_krw', type: 'int', nullable: true })
  budgetKrw: number | null;

  @OneToMany(() => ScheduleItemEntity, (item) => item.trip)
  items: ScheduleItemEntity[];

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

import { Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DASHBOARD_CORE_PATTERNS, type DivisionDto, type SegmentDto } from '@app/common';

@Controller()
export class ReferenceDataController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.SEGMENTS_LIST)
  async segments(): Promise<SegmentDto[]> {
    return this.dataSource.query(
      `SELECT "id"::text AS "id", "name", "code" FROM "dash_core"."segments" WHERE "is_active" ORDER BY "id"`,
    );
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.DIVISIONS_LIST)
  async divisions(): Promise<DivisionDto[]> {
    return this.dataSource.query(
      `SELECT "id"::text AS "id", "segment_id"::text AS "segmentId", "name", "code"
       FROM "dash_core"."divisions" WHERE "is_active" ORDER BY "id"`,
    );
  }
}

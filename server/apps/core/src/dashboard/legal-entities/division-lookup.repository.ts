import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type SegmentDivision = { id: string; isActive: boolean };

/** A division must belong to the legal entity's segment; segments without divisions (e.g. Services) allow none. */
@Injectable()
export class DivisionLookupRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findBySegment(segmentId: string): Promise<SegmentDivision[]> {
    const rows: { id: unknown; isActive: unknown }[] = await this.dataSource.query(
      `SELECT "id"::text AS "id", "is_active" AS "isActive" FROM "dash_core"."divisions" WHERE "segment_id" = $1`,
      [segmentId],
    );
    return rows.map((row) => ({ id: String(row.id), isActive: Boolean(row.isActive) }));
  }
}

export function validateDivisionForSegment(
  segmentDivisions: SegmentDivision[],
  divisionId: string | null,
): { field: string; message: string } | null {
  if (divisionId !== null) {
    return segmentDivisions.some((division) => division.id === divisionId)
      ? null
      : { field: 'divisionId', message: 'Division does not belong to the selected segment' };
  }
  return segmentDivisions.some((division) => division.isActive)
    ? { field: 'divisionId', message: 'Division is required for the selected segment' }
    : null;
}

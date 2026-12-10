import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type LegalEntity = {
  id: string;
  organizationId: string;
  segmentId: string;
  divisionId: string | null;
  name: string;
  code: string;
  legalName: string;
  entityType: string;
  state?: string | null;
  ownerGroup?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateLegalEntityInput = {
  organizationId: string;
  segmentId: string;
  divisionId?: string | null;
  name: string;
  code: string;
  legalName: string;
  entityType: string;
  isActive?: boolean;
};

export type UpdateLegalEntityInput = Partial<CreateLegalEntityInput>;

const returningColumns = `
  "id", "organization_id" AS "organizationId", "segment_id"::text AS "segmentId",
  "division_id"::text AS "divisionId", "name", "code", "legal_name" AS "legalName",
  "entity_type" AS "entityType", "is_active" AS "isActive",
  "created_at" AS "createdAt", "updated_at" AS "updatedAt"
`;

const updateColumns: Record<keyof UpdateLegalEntityInput, string> = {
  organizationId: 'organization_id',
  segmentId: 'segment_id',
  divisionId: 'division_id',
  name: 'name',
  code: 'code',
  legalName: 'legal_name',
  entityType: 'entity_type',
  isActive: 'is_active',
};

@Injectable()
export class LegalEntityRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(organizationId?: string): Promise<LegalEntity[]> {
    const listColumns = `
      ${returningColumns},
      (SELECT string_agg(DISTINCT l."state", ', ' ORDER BY l."state")
       FROM "dash_core"."locations" l
       WHERE l."legal_entity_id" = legal_entities."id" AND l."state" IS NOT NULL) AS "state",
      (SELECT string_agg(DISTINCT og."name", ', ' ORDER BY og."name")
       FROM "dash_core"."owner_groups" og
       JOIN "dash_core"."owner_group_legal_entities" ogle ON ogle."owner_group_id" = og."id"
       WHERE ogle."legal_entity_id" = legal_entities."id") AS "ownerGroup"
    `;
    const rows: Record<string, unknown>[] = organizationId
      ? await this.dataSource.query(
          `SELECT ${listColumns} FROM "dash_core"."legal_entities" WHERE "organization_id" = $1 ORDER BY "id"`,
          [organizationId],
        )
      : await this.dataSource.query(`SELECT ${listColumns} FROM "dash_core"."legal_entities" ORDER BY "id"`);
    return rows.map(toLegalEntity);
  }

  async findById(id: string): Promise<LegalEntity | null> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns} FROM "dash_core"."legal_entities" WHERE "id" = $1`,
      [id],
    );
    return rows[0] ? toLegalEntity(rows[0]) : null;
  }

  async create(input: CreateLegalEntityInput): Promise<LegalEntity> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `INSERT INTO "dash_core"."legal_entities"
         ("organization_id", "segment_id", "division_id", "name", "code", "legal_name", "entity_type", "is_active")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${returningColumns}`,
      [
        input.organizationId,
        input.segmentId,
        input.divisionId ?? null,
        input.name,
        input.code,
        input.legalName,
        input.entityType,
        input.isActive ?? true,
      ],
    );
    const row = rows[0];
    if (!row) throw new Error('Database did not return the created legal entity');
    return toLegalEntity(row);
  }

  async update(id: string, input: UpdateLegalEntityInput): Promise<LegalEntity | null> {
    const entries = Object.entries(input) as [keyof UpdateLegalEntityInput, unknown][];
    const assignments = entries.map(([key], index) => `"${updateColumns[key]}" = $${index + 1}`);
    assignments.push('"updated_at" = now()');
    const values = entries.map(([, value]) => value);
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `UPDATE "dash_core"."legal_entities" SET ${assignments.join(', ')} WHERE "id" = $${entries.length + 1} RETURNING ${returningColumns}`,
      [...values, id],
    );
    return rows[0] ? toLegalEntity(rows[0]) : null;
  }

  async delete(id: string): Promise<boolean> {
    const rows: { id: string }[] = await this.dataSource.query(
      'DELETE FROM "dash_core"."legal_entities" WHERE "id" = $1 RETURNING "id"',
      [id],
    );
    return rows.length > 0;
  }
}

function toLegalEntity(row: Record<string, unknown>): LegalEntity {
  return {
    id: String(row.id),
    organizationId: String(row.organizationId),
    segmentId: String(row.segmentId),
    divisionId: row.divisionId === null || row.divisionId === undefined ? null : String(row.divisionId),
    name: String(row.name),
    code: String(row.code),
    legalName: String(row.legalName),
    entityType: String(row.entityType),
    ...(row.state !== undefined ? { state: row.state === null ? null : String(row.state) } : {}),
    ...(row.ownerGroup !== undefined ? { ownerGroup: row.ownerGroup === null ? null : String(row.ownerGroup) } : {}),
    isActive: Boolean(row.isActive),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function toIsoString(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return date.toISOString();
}

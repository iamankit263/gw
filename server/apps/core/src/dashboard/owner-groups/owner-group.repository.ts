import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RpcException } from '@nestjs/microservices';

export type OwnerGroup = {
  id: string;
  legalEntityIds: string[];
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateOwnerGroupInput = {
  legalEntityIds: string[];
  name: string;
  code: string;
  description?: string | null;
  isActive?: boolean;
};

export type UpdateOwnerGroupInput = Partial<CreateOwnerGroupInput>;

const returningColumns = `
  "id", "name", "code", "description",
  "is_active" AS "isActive", "created_at" AS "createdAt", "updated_at" AS "updatedAt"
`;

const updateColumns: Record<Exclude<keyof UpdateOwnerGroupInput, 'legalEntityIds'>, string> = {
  name: 'name',
  code: 'code',
  description: 'description',
  isActive: 'is_active',
};

@Injectable()
export class OwnerGroupRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(organizationId?: string): Promise<OwnerGroup[]> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT og."id", og."name", og."code",
              og."description", og."is_active" AS "isActive", og."created_at" AS "createdAt",
              og."updated_at" AS "updatedAt",
              COALESCE(array_agg(ogle."legal_entity_id") FILTER (WHERE ogle."legal_entity_id" IS NOT NULL), '{}') AS "legalEntityIds"
       FROM "dash_core"."owner_groups" og
       LEFT JOIN "dash_core"."owner_group_legal_entities" ogle ON ogle."owner_group_id" = og."id"
       LEFT JOIN "dash_core"."legal_entities" le ON le."id" = ogle."legal_entity_id"
       ${organizationId ? 'WHERE le."organization_id" = $1' : ''}
       GROUP BY og."id"
       ORDER BY og."id"`,
      organizationId ? [organizationId] : [],
    );
    return rows.map(toOwnerGroup);
  }

  async findById(id: string): Promise<OwnerGroup | null> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns},
              COALESCE(array_agg(ogle."legal_entity_id") FILTER (WHERE ogle."legal_entity_id" IS NOT NULL), '{}') AS "legalEntityIds"
       FROM "dash_core"."owner_groups" og
       LEFT JOIN "dash_core"."owner_group_legal_entities" ogle ON ogle."owner_group_id" = og."id"
       WHERE og."id" = $1
       GROUP BY og."id"`,
      [id],
    );
    return rows[0] ? toOwnerGroup(rows[0]) : null;
  }

  async create(input: CreateOwnerGroupInput): Promise<OwnerGroup> {
    const legalEntityIds = [...new Set(input.legalEntityIds)];
    await this.assertLegalEntities(legalEntityIds);
    await this.assertLegalEntitiesAvailable(legalEntityIds);
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `INSERT INTO "dash_core"."owner_groups" ("name", "code", "description", "is_active")
       VALUES ($1, $2, $3, $4)
       RETURNING ${returningColumns}`,
      [input.name, input.code, input.description ?? null, input.isActive ?? true],
    );
    const row = rows[0];
    if (!row) throw new Error('Database did not return the created owner group');
    await this.syncLegalEntities(String(row.id), legalEntityIds);
    return this.findById(String(row.id)) as Promise<OwnerGroup>;
  }

  async update(id: string, input: UpdateOwnerGroupInput): Promise<OwnerGroup | null> {
    const entries = Object.entries(input).filter(([key]) => key !== 'legalEntityIds') as [
      Exclude<keyof UpdateOwnerGroupInput, 'legalEntityIds'>,
      unknown,
    ][];
    let row: Record<string, unknown> | undefined;
    if (entries.length > 0) {
      const assignments = entries.map(([key], index) => `"${updateColumns[key]}" = $${index + 1}`);
      assignments.push('"updated_at" = now()');
      const values = entries.map(([, value]) => value);
      const rows: Record<string, unknown>[] = await this.dataSource.query(
        `UPDATE "dash_core"."owner_groups" SET ${assignments.join(', ')} WHERE "id" = $${entries.length + 1} RETURNING ${returningColumns}`,
        [...values, id],
      );
      row = rows[0];
      if (!row) return null;
    } else if (!(await this.findById(id))) {
      return null;
    }
    if (input.legalEntityIds !== undefined) {
      const legalEntityIds = [...new Set(input.legalEntityIds)];
      await this.assertLegalEntities(legalEntityIds);
      await this.assertLegalEntitiesAvailable(legalEntityIds, id);
      await this.syncLegalEntities(id, legalEntityIds);
    }
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const rows: { id: string }[] = await this.dataSource.query(
      'DELETE FROM "dash_core"."owner_groups" WHERE "id" = $1 RETURNING "id"',
      [id],
    );
    return rows.length > 0;
  }

  private async assertLegalEntities(legalEntityIds: string[]): Promise<void> {
    if (legalEntityIds.length === 0) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Select at least one legal entity' });
    }
    const rows: Array<{ id: string }> = await this.dataSource.query(
      'SELECT "id" FROM "dash_core"."legal_entities" WHERE "id" = ANY($1::uuid[]) AND "is_active" = true',
      [legalEntityIds],
    );
    if (rows.length !== legalEntityIds.length) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'One or more legal entities are invalid' });
    }
  }

  private async assertLegalEntitiesAvailable(legalEntityIds: string[], ownerGroupId?: string): Promise<void> {
    const rows: Array<{ legalEntityId: string }> = await this.dataSource.query(
      `SELECT "legal_entity_id" AS "legalEntityId"
       FROM "dash_core"."owner_group_legal_entities"
       WHERE "legal_entity_id" = ANY($1::uuid[])
         ${ownerGroupId ? 'AND "owner_group_id" <> $2' : ''}`,
      ownerGroupId ? [legalEntityIds, ownerGroupId] : [legalEntityIds],
    );
    if (rows.length > 0) {
      throw new RpcException({
        status: 409,
        code: 'LEGAL_ENTITY_OWNER_GROUP_CONFLICT',
        message: `Legal entity ${rows[0].legalEntityId} is already assigned to another owner group`,
      });
    }
  }

  private async syncLegalEntities(ownerGroupId: string, legalEntityIds: string[]): Promise<void> {
    await this.dataSource.query('DELETE FROM "dash_core"."owner_group_legal_entities" WHERE "owner_group_id" = $1', [ownerGroupId]);
    await this.dataSource.query(
      `INSERT INTO "dash_core"."owner_group_legal_entities" ("owner_group_id", "legal_entity_id")
       SELECT $1, unnest($2::uuid[])`,
      [ownerGroupId, legalEntityIds],
    );
  }
}

function toOwnerGroup(row: Record<string, unknown>): OwnerGroup {
  return {
    id: String(row.id),
    legalEntityIds: Array.isArray(row.legalEntityIds) ? row.legalEntityIds.map(String) : [],
    name: String(row.name),
    code: String(row.code),
    description: row.description === null || row.description === undefined ? null : String(row.description),
    isActive: Boolean(row.isActive),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function toIsoString(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return date.toISOString();
}

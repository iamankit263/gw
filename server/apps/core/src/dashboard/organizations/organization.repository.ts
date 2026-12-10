import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type Organization = {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  status: string;
  address: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateOrganizationInput = {
  name: string;
  code: string;
  isActive?: boolean;
  status?: string;
  address?: string | null;
};

export type UpdateOrganizationInput = Partial<CreateOrganizationInput>;

const returningColumns = `
  "id", "name", "code",
  "is_active" AS "isActive", "status", "address",
  "created_at" AS "createdAt", "updated_at" AS "updatedAt"
`;

const updateColumns: Record<keyof UpdateOrganizationInput, string> = {
  name: 'name',
  code: 'code',
  isActive: 'is_active',
  status: 'status',
  address: 'address',
};

@Injectable()
export class OrganizationRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(): Promise<Organization[]> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns} FROM "dash_core"."organizations" ORDER BY "id"`,
    );
    return rows.map(toOrganization);
  }

  async findForUser(userId: string): Promise<Organization[]> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT DISTINCT
         o."id", o."name", o."code",
         o."is_active" AS "isActive", o."status", o."address",
         o."created_at" AS "createdAt", o."updated_at" AS "updatedAt"
       FROM "dash_core"."organizations" o
       JOIN "dash_core"."legal_entities" le ON le."organization_id" = o."id"
       JOIN "dash_auth"."users" u ON u."legal_entity_id" = le."id"
       WHERE u."id" = $1 AND u."is_active" = true
         AND le."is_active" = true AND o."is_active" = true
       ORDER BY o."name"`,
      [userId],
    );
    return rows.map(toOrganization);
  }

  async findById(id: string): Promise<Organization | null> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns} FROM "dash_core"."organizations" WHERE "id" = $1`,
      [id],
    );
    return rows[0] ? toOrganization(rows[0]) : null;
  }

  async userHasAccess(userId: string, organizationId: string, platformAdmin: boolean): Promise<boolean> {
    const rows: Array<{ allowed: boolean }> = await this.dataSource.query(
      `SELECT (
         o."is_active" = true AND (
           $3::boolean OR EXISTS (
             SELECT 1
             FROM "dash_auth"."users" u
             JOIN "dash_core"."legal_entities" le ON le."id" = u."legal_entity_id"
             WHERE u."id" = $2 AND u."is_active" = true
               AND le."organization_id" = o."id" AND le."is_active" = true
           )
         )
       ) AS allowed
       FROM "dash_core"."organizations" o
       WHERE o."id" = $1`,
      [organizationId, userId, platformAdmin],
    );
    return rows[0]?.allowed ?? false;
  }

  async create(input: CreateOrganizationInput): Promise<Organization> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `INSERT INTO "dash_core"."organizations"
         ("name", "code", "is_active", "status", "address")
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${returningColumns}`,
      [input.name, input.code, input.isActive ?? true, input.status ?? 'active', input.address ?? null],
    );
    const row = rows[0];
    if (!row) throw new Error('Database did not return the created organization');
    return toOrganization(row);
  }

  async update(id: string, input: UpdateOrganizationInput): Promise<Organization | null> {
    const entries = Object.entries(input) as [keyof UpdateOrganizationInput, unknown][];
    const assignments = entries.map(([key], index) => `"${updateColumns[key]}" = $${index + 1}`);
    assignments.push('"updated_at" = now()');
    const values = entries.map(([, value]) => value);
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `UPDATE "dash_core"."organizations"
       SET ${assignments.join(', ')}
       WHERE "id" = $${entries.length + 1}
       RETURNING ${returningColumns}`,
      [...values, id],
    );
    return rows[0] ? toOrganization(rows[0]) : null;
  }

  async delete(id: string): Promise<boolean> {
    const rows: { id: string }[] = await this.dataSource.query(
      'DELETE FROM "dash_core"."organizations" WHERE "id" = $1 RETURNING "id"',
      [id],
    );
    return rows.length > 0;
  }
}

function toOrganization(row: Record<string, unknown>): Organization {
  return {
    id: String(row.id),
    name: String(row.name),
    code: String(row.code),
    isActive: Boolean(row.isActive),
    status: String(row.status),
    address: row.address === null || row.address === undefined ? null : String(row.address),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function toIsoString(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return date.toISOString();
}

import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type DashboardRole = {
  id: number;
  name: string;
  description: string | null;
  scopeType: 'PLATFORM' | 'ENTITY';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type LegalEntitySummary = { id: string; name: string; code: string | null };

const roleColumns = `
  "id", "name", "description", "scope_type" AS "scopeType",
  "is_active" AS "isActive",
  "created_at" AS "createdAt", "updated_at" AS "updatedAt"
`;

/** Roles live in dash_core (owned by the core service's RBAC module); auth only reads them. */
@Injectable()
export class DashboardRoleRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(): Promise<DashboardRole[]> {
    return this.dataSource.query(`SELECT ${roleColumns} FROM "dash_core"."roles" ORDER BY "id" ASC`);
  }

  async findById(id: number): Promise<DashboardRole | null> {
    const rows: DashboardRole[] = await this.dataSource.query(
      `SELECT ${roleColumns} FROM "dash_core"."roles" WHERE "id" = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async findByName(name: string): Promise<DashboardRole | null> {
    const rows: DashboardRole[] = await this.dataSource.query(
      `SELECT ${roleColumns} FROM "dash_core"."roles" WHERE lower("name") = lower($1) LIMIT 1`,
      [name],
    );
    return rows[0] ?? null;
  }
}

/** Legal entities live in dash_core too; auth only reads summaries for user profile lookups. */
@Injectable()
export class DashboardLegalEntityLookupRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findSummariesByIds(ids: string[]): Promise<LegalEntitySummary[]> {
    if (ids.length === 0) return [];
    return this.dataSource.query(
      `SELECT "id", "name", "code" FROM "dash_core"."legal_entities" WHERE "id" = ANY($1::uuid[]) ORDER BY "name"`,
      [ids],
    );
  }

  async listActive(): Promise<LegalEntitySummary[]> {
    return this.dataSource.query(
      `SELECT "id", "name", "code" FROM "dash_core"."legal_entities" WHERE "is_active" = true ORDER BY "name"`,
    );
  }

  async findByCode(code: string): Promise<LegalEntitySummary | null> {
    const rows: LegalEntitySummary[] = await this.dataSource.query(
      `SELECT "id", "name", "code" FROM "dash_core"."legal_entities" WHERE lower("code") = lower($1) LIMIT 1`,
      [code],
    );
    return rows[0] ?? null;
  }
}

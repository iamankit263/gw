import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type Location = {
  id: string;
  legalEntityId: string;
  legalEntityName: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  roomCount: number;
  managerName: string | null;
  franchiseId?: string | null;
  status?: string | null;
  territoryTier?: string | null;
  faSignedDate?: string | null;
  goLiveDate?: string | null;
  accountName: string | null;
  clientId: string | null;
  hasClientSecret: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateLocationStorageInput = {
  legalEntityId: string;
  name: string;
  code: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  roomCount?: number;
  managerName?: string | null;
  status?: string | null;
  territoryTier?: string | null;
  faSignedDate?: string | null;
  goLiveDate?: string | null;
  accountName?: string | null;
  clientId?: string | null;
  clientSecretEncrypted?: string | null;
  isActive?: boolean;
};

export type UpdateLocationStorageInput = Partial<CreateLocationStorageInput>;

const returningColumns = `
  l."id", l."legal_entity_id" AS "legalEntityId", le."name" AS "legalEntityName",
  l."name", l."code", l."address", l."city", l."state", l."country",
  l."postal_code" AS "postalCode", l."room_count" AS "roomCount", l."manager_name" AS "managerName",
  l."franchise_id" AS "franchiseId", l."status", l."territory_tier" AS "territoryTier",
  l."fa_signed_date"::text AS "faSignedDate", l."go_live_date"::text AS "goLiveDate",
  l."account_name" AS "accountName", l."client_id" AS "clientId",
  (l."client_secret_enc" IS NOT NULL) AS "hasClientSecret",
  l."is_active" AS "isActive", l."created_at" AS "createdAt", l."updated_at" AS "updatedAt"
`;

const updateColumns: Record<keyof UpdateLocationStorageInput, string> = {
  legalEntityId: 'legal_entity_id',
  name: 'name',
  code: 'code',
  address: 'address',
  city: 'city',
  state: 'state',
  country: 'country',
  postalCode: 'postal_code',
  roomCount: 'room_count',
  managerName: 'manager_name',
  status: 'status',
  territoryTier: 'territory_tier',
  faSignedDate: 'fa_signed_date',
  goLiveDate: 'go_live_date',
  accountName: 'account_name',
  clientId: 'client_id',
  clientSecretEncrypted: 'client_secret_enc',
  isActive: 'is_active',
};

@Injectable()
export class LocationRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(legalEntityId?: string, organizationId?: string): Promise<Location[]> {
    const conditions: string[] = [];
    const values: string[] = [];
    if (legalEntityId) {
      values.push(legalEntityId);
      conditions.push(`l."legal_entity_id" = $${values.length}`);
    }
    if (organizationId) {
      values.push(organizationId);
      conditions.push(`le."organization_id" = $${values.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns}
       FROM "dash_core"."locations" l
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       ${where}
       ORDER BY l."id"`,
      values,
    );
    return rows.map(toLocation);
  }

  async findById(id: string): Promise<Location | null> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns}
       FROM "dash_core"."locations" l
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE l."id" = $1`,
      [id],
    );
    return rows[0] ? toLocation(rows[0]) : null;
  }

  async create(input: CreateLocationStorageInput): Promise<Location> {
    return this.dataSource.transaction(async (manager) => {
      const configurations: { id: string }[] = await manager.query(
        'INSERT INTO "dash_core"."franchise_configuration_master" DEFAULT VALUES RETURNING "id"',
      );
      const franchiseId = configurations[0]?.id;
      if (!franchiseId) throw new Error('Database did not return the franchise configuration');
      const rows: Record<string, unknown>[] = await manager.query(
        `INSERT INTO "dash_core"."locations"
           ("legal_entity_id", "name", "code", "address", "city", "state",
            "country", "postal_code", "room_count", "manager_name", "account_name",
            "client_id", "client_secret_enc", "is_active", "franchise_id", "status", "territory_tier", "fa_signed_date", "go_live_date")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
         RETURNING "id"`,
        [
          input.legalEntityId,
          input.name,
          input.code,
          input.address ?? null,
          input.city ?? null,
          input.state ?? null,
          input.country ?? null,
          input.postalCode ?? null,
          input.roomCount ?? 0,
          input.managerName ?? null,
          input.accountName ?? null,
          input.clientId ?? null,
          input.clientSecretEncrypted ?? null,
          input.isActive ?? true,
          franchiseId,
          input.status ?? null,
          input.territoryTier ?? null,
          input.faSignedDate ?? null,
          input.goLiveDate ?? null,
        ],
      );
      const row = rows[0];
      if (!row) throw new Error('Database did not return the created location');
      const savedRows: Record<string, unknown>[] = await manager.query(
        `SELECT ${returningColumns} FROM "dash_core"."locations" l
         JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id" WHERE l."id" = $1`,
        [row.id],
      );
      if (!savedRows[0]) throw new Error('Database did not return the created location');
      return toLocation(savedRows[0]);
    });
  }

  async update(id: string, input: UpdateLocationStorageInput): Promise<Location | null> {
    const entries = Object.entries(input) as [keyof UpdateLocationStorageInput, unknown][];
    const assignments = entries.map(([key], index) => `"${updateColumns[key]}" = $${index + 1}`);
    assignments.push('"updated_at" = now()');
    const values = entries.map(([, value]) => value);
    const rows: { id: string }[] = await this.dataSource.query(
      `UPDATE "dash_core"."locations" SET ${assignments.join(', ')} WHERE "id" = $${entries.length + 1} RETURNING "id"`,
      [...values, id],
    );
    return rows[0] ? this.findById(id) : null;
  }

  async delete(id: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const rows: { id: string; franchiseId: string | null }[] = await manager.query(
        'DELETE FROM "dash_core"."locations" WHERE "id" = $1 RETURNING "id", "franchise_id" AS "franchiseId"',
        [id],
      );
      if (rows[0]?.franchiseId) {
        await manager.query('DELETE FROM "dash_core"."franchise_configuration_master" WHERE "id" = $1', [rows[0].franchiseId]);
      }
      return rows.length > 0;
    });
  }
}

function toLocation(row: Record<string, unknown>): Location {
  const nullable = (value: unknown) => (value === null || value === undefined ? null : String(value));
  return {
    id: String(row.id),
    legalEntityId: String(row.legalEntityId),
    legalEntityName: String(row.legalEntityName),
    name: String(row.name),
    code: String(row.code),
    address: nullable(row.address),
    city: nullable(row.city),
    state: nullable(row.state),
    country: nullable(row.country),
    postalCode: nullable(row.postalCode),
    roomCount: Number(row.roomCount ?? 0),
    managerName: nullable(row.managerName),
    franchiseId: nullable(row.franchiseId),
    status: nullable(row.status),
    territoryTier: nullable(row.territoryTier),
    faSignedDate: nullable(row.faSignedDate),
    goLiveDate: nullable(row.goLiveDate),
    accountName: nullable(row.accountName),
    clientId: nullable(row.clientId),
    hasClientSecret: Boolean(row.hasClientSecret),
    isActive: Boolean(row.isActive),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function toIsoString(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return date.toISOString();
}

import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import type { ConfigSetup, ConfigSetupType, GuestServiceSetup, GuestServiceSetupInput, RatesSetup, RatesSetupInput } from './franchise-config.types.js';

type Row = Record<string, unknown>;
type Queryable = Pick<EntityManager, 'query'>;

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}
function toIsoString(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return date.toISOString();
}
function notFound(message: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message });
}
function isUniqueViolation(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505') {
    const constraint = (error as { constraint?: unknown }).constraint;
    return typeof constraint === 'string' ? constraint : '';
  }
  return undefined;
}

const setupColumns = `
  s."id", s."config_type" AS "configType", s."name", s."is_default" AS "isDefault",
  s."created_at" AS "createdAt", s."created_by" AS "createdBy",
  s."updated_at" AS "updatedAt", s."updated_by" AS "updatedBy",
  r."trust_state" AS "trustState",
  r."royalty_pct"::float8 AS "royaltyPct", r."royalty_charged_on" AS "royaltyChargedOn",
  r."brand_fund_pct"::float8 AS "brandFundPct", r."brand_fund_charged_on" AS "brandFundChargedOn",
  r."admin_fee_pct"::float8 AS "adminFeePct",
  g."enrolled", g."per_reservation_fee"::float8 AS "perReservationFee", g."flat_fee"::float8 AS "flatFee",
  COALESCE((
    SELECT array_agg(btrim(x."source") ORDER BY btrim(x."source"))
    FROM "dash_core"."gs_fee_default_sources" x WHERE x."setup_id" = s."id"
  ), ARRAY[]::text[]) AS "sources"
`;

const setupJoins = `
  FROM "dash_core"."config_default_setup" s
  LEFT JOIN "dash_core"."rate_defaults" r ON r."setup_id" = s."id"
  LEFT JOIN "dash_core"."gs_fee_defaults" g ON g."setup_id" = s."id"
`;

@Injectable()
export class ConfigDefaultsRepository {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  async list(organizationId: string, configType?: ConfigSetupType): Promise<ConfigSetup[]> {
    const values: string[] = [organizationId];
    if (configType) values.push(configType);
    const rows: Row[] = await this.database.query(
      `SELECT ${setupColumns} ${setupJoins}
       WHERE s."organization_id" = $1${configType ? ' AND s."config_type" = $2' : ''}
       ORDER BY s."config_type", s."is_default" DESC, lower(s."name")`,
      values,
    );
    return rows.map(toSetup);
  }

  saveRates(organizationId: string, setupId: string | null, input: RatesSetupInput, actor: string): Promise<RatesSetup> {
    return this.save(organizationId, 'rates', setupId, input, actor, async (manager, id) => {
      await manager.query(
        `INSERT INTO "dash_core"."rate_defaults"
           ("setup_id", "trust_state", "royalty_pct", "royalty_charged_on", "brand_fund_pct", "brand_fund_charged_on", "admin_fee_pct")
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT ("setup_id") DO UPDATE SET
           "trust_state" = EXCLUDED."trust_state",
           "royalty_pct" = EXCLUDED."royalty_pct", "royalty_charged_on" = EXCLUDED."royalty_charged_on",
           "brand_fund_pct" = EXCLUDED."brand_fund_pct", "brand_fund_charged_on" = EXCLUDED."brand_fund_charged_on",
           "admin_fee_pct" = EXCLUDED."admin_fee_pct"`,
        [id, input.trustState, input.royaltyPct, input.royaltyChargedOn, input.brandFundPct, input.brandFundChargedOn, input.adminFeePct],
      );
    }) as Promise<RatesSetup>;
  }

  saveGuestService(organizationId: string, setupId: string | null, input: GuestServiceSetupInput, actor: string): Promise<GuestServiceSetup> {
    return this.save(organizationId, 'guest_service_fee', setupId, input, actor, async (manager, id) => {
      await manager.query(
        `INSERT INTO "dash_core"."gs_fee_defaults" ("setup_id", "enrolled", "per_reservation_fee", "flat_fee")
         VALUES ($1, $2, $3, $4)
         ON CONFLICT ("setup_id") DO UPDATE SET
           "enrolled" = EXCLUDED."enrolled", "per_reservation_fee" = EXCLUDED."per_reservation_fee", "flat_fee" = EXCLUDED."flat_fee"`,
        [id, input.enrolled, input.perReservationFee, input.flatFee],
      );
      await manager.query(`DELETE FROM "dash_core"."gs_fee_default_sources" WHERE "setup_id" = $1`, [id]);
      if (input.sources.length > 0) {
        await manager.query(`INSERT INTO "dash_core"."gs_fee_default_sources" ("setup_id", "source") SELECT $1::uuid, unnest($2::text[])`, [id, input.sources]);
      }
    }) as Promise<GuestServiceSetup>;
  }

  async setDefault(organizationId: string, setupId: string, actor: string): Promise<ConfigSetup> {
    return this.database.transaction(async (manager) => {
      const current = await lockSetup(manager, organizationId, setupId);
      if (!current.isDefault) await makeDefault(manager, organizationId, current.configType, setupId, actor);
      return findSetup(manager, organizationId, setupId);
    });
  }

  private async save(
    organizationId: string,
    configType: ConfigSetupType,
    setupId: string | null,
    input: { name: string; isDefault: boolean },
    actor: string,
    saveTerms: (manager: EntityManager, id: string) => Promise<void>,
  ): Promise<ConfigSetup> {
    try {
      return await this.database.transaction(async (manager) => {
        let id: string;
        let wasDefault = false;
        if (setupId) {
          const current = await lockSetup(manager, organizationId, setupId, configType);
          id = current.id;
          wasDefault = current.isDefault;
          await manager.query(`UPDATE "dash_core"."config_default_setup" SET "name" = $2, "updated_by" = $3, "updated_at" = now() WHERE "id" = $1`, [id, input.name, actor]);
        } else {
          const rows: { id: string }[] = await manager.query(
            `INSERT INTO "dash_core"."config_default_setup" ("organization_id", "config_type", "name", "created_by", "updated_by")
             VALUES ($1, $2, $3, $4, $4) RETURNING "id"`,
            [organizationId, configType, input.name, actor],
          );
          if (!rows[0]?.id) throw new Error('Database did not return the created setup');
          id = rows[0].id;
        }
        await saveTerms(manager, id);
        const others: { count: string }[] = await manager.query(
          `SELECT count(*) AS "count" FROM "dash_core"."config_default_setup"
           WHERE "organization_id" = $1 AND "config_type" = $2 AND "is_default" = true AND "id" <> $3`,
          [organizationId, configType, id],
        );
        const hasOtherDefault = Number(others[0]?.count ?? 0) > 0;
        if (!wasDefault && (input.isDefault || !hasOtherDefault)) {
          await makeDefault(manager, organizationId, configType, id, actor);
        }
        return findSetup(manager, organizationId, id);
      });
    } catch (error) {
      const constraint = isUniqueViolation(error);
      if (constraint !== undefined) {
        if (constraint === 'UQ_config_default_setup_default') {
          throw new RpcException({ status: 409, code: 'DEFAULT_SETUP_CONFLICT', message: 'Another setup was made the default at the same time. Try again.' });
        }
        throw new RpcException({ status: 409, code: 'SETUP_NAME_CONFLICT', message: 'A setup with this name already exists for this type.' });
      }
      throw error;
    }
  }
}

async function lockSetup(manager: Queryable, organizationId: string, setupId: string, configType?: ConfigSetupType) {
  const rows: { id: string; configType: ConfigSetupType; isDefault: boolean }[] = await manager.query(
    `SELECT s."id", s."config_type" AS "configType", s."is_default" AS "isDefault"
     FROM "dash_core"."config_default_setup" s WHERE s."id" = $1 AND s."organization_id" = $2 FOR UPDATE`,
    [setupId, organizationId],
  );
  if (!rows[0] || (configType && rows[0].configType !== configType)) throw notFound('Default setup not found');
  return rows[0];
}

async function makeDefault(manager: Queryable, organizationId: string, configType: ConfigSetupType, setupId: string, actor: string): Promise<void> {
  await manager.query(
    `UPDATE "dash_core"."config_default_setup" SET "is_default" = false, "updated_by" = $4, "updated_at" = now()
     WHERE "organization_id" = $1 AND "config_type" = $2 AND "is_default" = true AND "id" <> $3`,
    [organizationId, configType, setupId, actor],
  );
  await manager.query(`UPDATE "dash_core"."config_default_setup" SET "is_default" = true, "updated_by" = $2, "updated_at" = now() WHERE "id" = $1`, [setupId, actor]);
}

async function findSetup(manager: Queryable, organizationId: string, setupId: string): Promise<ConfigSetup> {
  const rows: Row[] = await manager.query(`SELECT ${setupColumns} ${setupJoins} WHERE s."id" = $1 AND s."organization_id" = $2`, [setupId, organizationId]);
  if (!rows[0]) throw notFound('Default setup not found');
  return toSetup(rows[0]);
}

function toSetup(row: Row): ConfigSetup {
  const base = {
    id: String(row.id),
    name: String(row.name),
    isDefault: Boolean(row.isDefault),
    createdAt: toIsoString(row.createdAt),
    createdBy: nullableString(row.createdBy),
    updatedAt: toIsoString(row.updatedAt),
    updatedBy: nullableString(row.updatedBy),
  };
  if (row.configType === 'rates') {
    return {
      ...base,
      configType: 'rates',
      trustState: Boolean(row.trustState),
      royaltyPct: Number(row.royaltyPct ?? 0),
      royaltyChargedOn: String(row.royaltyChargedOn ?? 'net_revenue') as RatesSetup['royaltyChargedOn'],
      brandFundPct: Number(row.brandFundPct ?? 0),
      brandFundChargedOn: String(row.brandFundChargedOn ?? 'gross_revenue') as RatesSetup['brandFundChargedOn'],
      adminFeePct: Number(row.adminFeePct ?? 0),
    };
  }
  return {
    ...base,
    configType: 'guest_service_fee',
    enrolled: Boolean(row.enrolled),
    perReservationFee: row.perReservationFee === null || row.perReservationFee === undefined ? null : Number(row.perReservationFee),
    flatFee: row.flatFee === null || row.flatFee === undefined ? null : Number(row.flatFee),
    sources: Array.isArray(row.sources) ? row.sources.map(String) : [],
  };
}

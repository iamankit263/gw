import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import type { CorpFranchise, RateType } from '@app/common';
import type {
  ConfigKind,
  FranchiseConfigRecord,
  GmfSourceRow,
  GmfVersion,
  GmfVersionInput,
  GuestServiceVersion,
  GuestServiceVersionInput,
  RateVersion,
  RateVersionInput,
  ReservationSource,
  ReservationSourceInput,
  ReservationSourceRecord,
  TrustVersion,
  TrustVersionInput,
  VersionBase,
} from './franchise-config.types.js';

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
function conflict(code: string, message: string): RpcException {
  return new RpcException({ status: 409, code, message });
}
function badRequest(message: string, field?: string): RpcException {
  return new RpcException({ status: 400, code: 'VALIDATION_ERROR', message, ...(field ? { details: [{ field, message }] } : {}) });
}

const versionColumns = `
  v."id", v."start_date"::text AS "startDate", v."note",
  (v."start_date" <= CURRENT_DATE) AS "started",
  v."created_at" AS "createdAt", v."created_by" AS "createdBy",
  v."updated_at" AS "updatedAt", v."updated_by" AS "updatedBy"
`;

const tables: Record<ConfigKind, string> = {
  trust: 'franchise_trust_config',
  rate: 'franchise_rate_config',
  gs: 'franchise_gs_config',
  gmf: 'franchise_gmf_config',
};

@Injectable()
export class FranchiseConfigRepository {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  async getRecord(franchiseId: string, organizationId: string): Promise<FranchiseConfigRecord> {
    const owner = await findFranchise(this.database, franchiseId, organizationId);
    const [trustConfig, rates, gsConfig, gmfConfig] = await Promise.all([
      listTrust(this.database, franchiseId),
      listRates(this.database, franchiseId),
      listGuestService(this.database, franchiseId),
      listGmf(this.database, franchiseId),
    ]);

    const hasAnyVersion = trustConfig.length > 0 || rates.length > 0 || gsConfig.length > 0 || gmfConfig.length > 0;
    if (!hasAnyVersion) {
      throw conflict('NO_VERSIONS', 'This franchise configuration has no versions. Complete onboarding or seed from default setups to create initial versions.');
    }

    return {
      id: franchiseId,
      locationId: owner.locationId,
      faSignedDate: owner.faSignedDate,
      corpFranchise: owner.corpFranchise,
      trustConfig,
      rateConfig: {
        royalty: markCurrent(rates.filter((row) => row.rateType === 'royalty')),
        brandFund: markCurrent(rates.filter((row) => row.rateType === 'brand_fund')),
        adminFee: markCurrent(rates.filter((row) => row.rateType === 'admin_fee')),
      },
      gsConfig,
      gmfConfig,
    };
  }

  async setCorpFranchise(franchiseId: string, organizationId: string, value: CorpFranchise): Promise<{ id: string; corpFranchise: CorpFranchise }> {
    await findFranchise(this.database, franchiseId, organizationId);
    await this.database.query(`UPDATE "dash_core"."franchise_configuration_master" SET "corp_franchise" = $2, "updated_at" = now() WHERE "id" = $1`, [franchiseId, value]);
    return { id: franchiseId, corpFranchise: value };
  }

  saveTrust(franchiseId: string, organizationId: string, configId: string | null, input: TrustVersionInput, actor: string): Promise<TrustVersion[]> {
    return this.write(franchiseId, organizationId, async (manager, faSignedDate) => {
      validateVersionDate(input.startDate, faSignedDate);
      if (configId) {
        await requireUpdated(
          manager.query(
            `UPDATE "dash_core"."franchise_trust_config"
             SET "start_date" = $3::date, "trust_state" = $4, "note" = $5, "updated_by" = $6, "updated_at" = now()
             WHERE "id" = $1 AND "franchise_id" = $2 RETURNING "id"`,
            [configId, franchiseId, input.startDate, input.trustState, input.note, actor],
          ),
        );
      } else {
        await manager.query(
          `INSERT INTO "dash_core"."franchise_trust_config" ("franchise_id", "start_date", "trust_state", "note", "created_by", "updated_by")
           VALUES ($1, $2::date, $3, $4, $5, $5)`,
          [franchiseId, input.startDate, input.trustState, input.note, actor],
        );
      }
      return listTrust(manager, franchiseId);
    });
  }

  saveRate(franchiseId: string, organizationId: string, rateType: RateType, configId: string | null, input: RateVersionInput, actor: string): Promise<RateVersion[]> {
    return this.write(franchiseId, organizationId, async (manager, faSignedDate) => {
      validateVersionDate(input.startDate, faSignedDate);
      if (configId) {
        await requireUpdated(
          manager.query(
            `UPDATE "dash_core"."franchise_rate_config"
             SET "start_date" = $4::date, "rate_pct" = $5, "charged_on" = $6, "note" = $7, "updated_by" = $8, "updated_at" = now()
             WHERE "id" = $1 AND "franchise_id" = $2 AND "rate_type" = $3 RETURNING "id"`,
            [configId, franchiseId, rateType, input.startDate, input.ratePct, input.chargedOn, input.note, actor],
          ),
        );
      } else {
        await manager.query(
          `INSERT INTO "dash_core"."franchise_rate_config"
             ("franchise_id", "rate_type", "start_date", "rate_pct", "charged_on", "note", "created_by", "updated_by")
           VALUES ($1, $2, $3::date, $4, $5, $6, $7, $7)`,
          [franchiseId, rateType, input.startDate, input.ratePct, input.chargedOn, input.note, actor],
        );
      }
      return markCurrent(await listRates(manager, franchiseId, rateType));
    });
  }

  saveGuestService(franchiseId: string, organizationId: string, configId: string | null, input: GuestServiceVersionInput, actor: string): Promise<GuestServiceVersion[]> {
    return this.write(franchiseId, organizationId, async (manager, faSignedDate) => {
      validateVersionDate(input.startDate, faSignedDate);
      let id = configId;
      if (id) {
        await requireUpdated(
          manager.query(
            `UPDATE "dash_core"."franchise_gs_config"
             SET "start_date" = $3::date, "enrolled" = $4, "per_reservation_fee" = $5, "flat_fee" = $6,
                 "note" = $7, "updated_by" = $8, "updated_at" = now()
             WHERE "id" = $1 AND "franchise_id" = $2 RETURNING "id"`,
            [id, franchiseId, input.startDate, input.enrolled, input.perReservationFee, input.flatFee, input.note, actor],
          ),
        );
        await manager.query(`DELETE FROM "dash_core"."franchise_gs_config_sources" WHERE "config_id" = $1`, [id]);
      } else {
        const rows: { id: string }[] = await manager.query(
          `INSERT INTO "dash_core"."franchise_gs_config"
             ("franchise_id", "start_date", "enrolled", "per_reservation_fee", "flat_fee", "note", "created_by", "updated_by")
           VALUES ($1, $2::date, $3, $4, $5, $6, $7, $7) RETURNING "id"`,
          [franchiseId, input.startDate, input.enrolled, input.perReservationFee, input.flatFee, input.note, actor],
        );
        id = requireId(rows);
      }
      if (input.sources.length > 0) {
        await manager.query(`INSERT INTO "dash_core"."franchise_gs_config_sources" ("config_id", "source") SELECT $1::uuid, unnest($2::text[])`, [id, input.sources]);
      }
      return listGuestService(manager, franchiseId);
    });
  }

  saveGmf(franchiseId: string, organizationId: string, configId: string | null, input: GmfVersionInput, actor: string): Promise<GmfVersion[]> {
    return this.write(franchiseId, organizationId, async (manager, faSignedDate) => {
      validateVersionDate(input.startDate, faSignedDate);
      await assertCompleteSnapshot(manager, input.sources);
      let id = configId;
      if (id) {
        await requireUpdated(
          manager.query(
            `UPDATE "dash_core"."franchise_gmf_config"
             SET "start_date" = $3::date, "note" = $4, "updated_by" = $5, "updated_at" = now()
             WHERE "id" = $1 AND "franchise_id" = $2 RETURNING "id"`,
            [id, franchiseId, input.startDate, input.note, actor],
          ),
        );
        await manager.query(`DELETE FROM "dash_core"."franchise_gmf_config_sources" WHERE "config_id" = $1`, [id]);
      } else {
        const rows: { id: string }[] = await manager.query(
          `INSERT INTO "dash_core"."franchise_gmf_config" ("franchise_id", "start_date", "note", "created_by", "updated_by")
           VALUES ($1, $2::date, $3, $4, $4) RETURNING "id"`,
          [franchiseId, input.startDate, input.note, actor],
        );
        id = requireId(rows);
      }
      if (input.sources.length > 0) {
        await manager.query(
          `INSERT INTO "dash_core"."franchise_gmf_config_sources"
             ("config_id", "source", "ota_commission_pct", "merchant_fee_pct", "commission_charged_on")
           SELECT $1::uuid, x."source", x."otaCommissionPct", x."merchantFeePct", x."commissionChargedOn"
           FROM jsonb_to_recordset($2::jsonb)
             AS x("source" text, "otaCommissionPct" numeric, "merchantFeePct" numeric, "commissionChargedOn" text)`,
          [id, JSON.stringify(input.sources)],
        );
      }
      return listGmf(manager, franchiseId);
    });
  }

  deleteVersion(franchiseId: string, organizationId: string, kind: 'trust', configId: string): Promise<TrustVersion[]>;
  deleteVersion(franchiseId: string, organizationId: string, kind: 'gs', configId: string): Promise<GuestServiceVersion[]>;
  deleteVersion(franchiseId: string, organizationId: string, kind: 'gmf', configId: string): Promise<GmfVersion[]>;
  deleteVersion(franchiseId: string, organizationId: string, kind: 'rate', configId: string, rateType: RateType): Promise<RateVersion[]>;
  deleteVersion(franchiseId: string, organizationId: string, kind: ConfigKind, configId: string, rateType?: RateType): Promise<unknown[]> {
    return this.write(franchiseId, organizationId, async (manager) => {
      const values: string[] = [configId, franchiseId];
      let rateFilter = '';
      if (kind === 'rate') {
        values.push(rateType ?? '');
        rateFilter = ' AND "rate_type" = $3';
      }

      let versionCheckQuery = '';
      if (kind === 'trust') versionCheckQuery = `SELECT COUNT(*) as "count" FROM "dash_core"."franchise_trust_config" WHERE "franchise_id" = $2 AND "start_date" <= CURRENT_DATE`;
      else if (kind === 'gs') versionCheckQuery = `SELECT COUNT(*) as "count" FROM "dash_core"."franchise_gs_config" WHERE "franchise_id" = $2 AND "start_date" <= CURRENT_DATE`;
      else if (kind === 'gmf') versionCheckQuery = `SELECT COUNT(*) as "count" FROM "dash_core"."franchise_gmf_config" WHERE "franchise_id" = $2 AND "start_date" <= CURRENT_DATE`;
      else if (kind === 'rate') versionCheckQuery = `SELECT COUNT(*) as "count" FROM "dash_core"."franchise_rate_config" WHERE "franchise_id" = $2 AND "rate_type" = $3 AND "start_date" <= CURRENT_DATE`;

      if (versionCheckQuery) {
        const countResult: { count: string }[] = await manager.query(versionCheckQuery, values);
        const currentCount = parseInt(countResult[0]?.count || '0', 10);
        if (currentCount === 1) {
          throw conflict('CANNOT_DELETE_ONLY_CURRENT_VERSION', 'Cannot delete the only active version for this configuration. At least one current/active version must exist.');
        }
      }

      await requireUpdated(manager.query(`DELETE FROM "dash_core"."${tables[kind]}" WHERE "id" = $1 AND "franchise_id" = $2${rateFilter} RETURNING "id"`, values));
      if (kind === 'trust') return listTrust(manager, franchiseId);
      if (kind === 'gs') return listGuestService(manager, franchiseId);
      if (kind === 'gmf') return listGmf(manager, franchiseId);
      return markCurrent(await listRates(manager, franchiseId, rateType));
    });
  }

  async gmfDefaults(franchiseId: string, organizationId: string): Promise<GmfSourceRow[]> {
    await findFranchise(this.database, franchiseId, organizationId);
    return (await listReservationSources(this.database)).map((row) => ({
      source: row.source,
      otaCommissionPct: row.otaFee,
      merchantFeePct: row.merchFee,
      commissionChargedOn: row.otaFeeChargedOn,
    }));
  }

  async listMaster(): Promise<ReservationSourceRecord[]> {
    const rows: Row[] = await this.database.query(
      `SELECT s."id", btrim(s."source") AS "source", s."ota_fee"::float8 AS "otaFee", s."merch_fee"::float8 AS "merchFee",
              s."ota_fee_charged_on" AS "otaFeeChargedOn", s."is_active" AS "isActive", s."updated_at" AS "updatedAt"
         FROM "dash_core"."reservation_sources" s ORDER BY btrim(s."source")`,
    );
    return rows.map(toMasterRecord);
  }

  async saveMaster(id: string | null, input: ReservationSourceInput): Promise<ReservationSourceRecord> {
    try {
      const rows: Row[] = id
        ? await this.database.query(
            `UPDATE "dash_core"."reservation_sources" SET "ota_fee" = $3, "merch_fee" = $4, "ota_fee_charged_on" = $5,
                    "is_active" = $6, "updated_at" = now()
              WHERE "id" = $1 AND lower(btrim("source")) = lower(btrim($2))
             RETURNING "id", btrim("source") AS "source", "ota_fee"::float8 AS "otaFee", "merch_fee"::float8 AS "merchFee",
                       "ota_fee_charged_on" AS "otaFeeChargedOn", "is_active" AS "isActive", "updated_at" AS "updatedAt"`,
            [id, input.source, input.otaFee, input.merchFee, input.otaFeeChargedOn, input.isActive],
          )
        : await this.database.query(
            `INSERT INTO "dash_core"."reservation_sources" ("source", "ota_fee", "merch_fee", "ota_fee_charged_on", "is_active")
             VALUES ($1, $2, $3, $4, $5)
             RETURNING "id", btrim("source") AS "source", "ota_fee"::float8 AS "otaFee", "merch_fee"::float8 AS "merchFee",
                       "ota_fee_charged_on" AS "otaFeeChargedOn", "is_active" AS "isActive", "updated_at" AS "updatedAt"`,
            [input.source, input.otaFee, input.merchFee, input.otaFeeChargedOn, input.isActive],
          );
      if (!rows[0]) {
        throw id
          ? notFound('Reservation source not found, or its name was changed. A source name cannot be changed after it is created.')
          : new RpcException({ status: 500, code: 'INTERNAL_ERROR', message: 'The reservation source was not saved' });
      }
      return toMasterRecord(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('DUPLICATE_SOURCE', `A reservation source named "${input.source}" already exists`);
      throw error;
    }
  }

  async reservationSources(): Promise<ReservationSource[]> {
    return listReservationSources(this.database);
  }

  private async write<T>(franchiseId: string, organizationId: string, work: (manager: EntityManager, faSignedDate: string | null) => Promise<T>): Promise<T> {
    try {
      return await this.database.transaction(async (manager) => {
        const owner = await findFranchise(manager, franchiseId, organizationId);
        return work(manager, owner.faSignedDate);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('VERSION_DATE_CONFLICT', 'A version with this start date already exists for this setting.');
      throw error;
    }
  }
}

export interface SeedSummary {
  trustCreated: boolean;
  rateCreated: boolean;
  gsCreated: boolean;
  gmfCreated: boolean;
  gmfSkipped: 'no_active_sources' | null;
}

export async function seedFirstVersions(
  manager: Queryable,
  input: { franchiseId: string; organizationId: string; startDate: string; ratesSetupId: string; guestServiceSetupId: string; actor: string },
): Promise<SeedSummary> {
  const { franchiseId, organizationId, startDate, actor } = input;
  const setups: { id: string; configType: string; name: string }[] = await manager.query(
    `SELECT s."id", s."config_type" AS "configType", s."name" FROM "dash_core"."config_default_setup" s
     WHERE s."organization_id" = $1 AND s."id" IN ($2, $3)`,
    [organizationId, input.ratesSetupId, input.guestServiceSetupId],
  );
  const rates = setups.find((setup) => setup.id === input.ratesSetupId && setup.configType === 'rates');
  const guestService = setups.find((setup) => setup.id === input.guestServiceSetupId && setup.configType === 'guest_service_fee');
  if (!rates || !guestService) throw conflict('SETUP_NOT_FOUND', 'The selected default setup no longer exists. Choose another setup.');
  const ratesNote = `Seeded from the "${rates.name}" rates setup.`;

  const trustResult = await manager.query(
    `INSERT INTO "dash_core"."franchise_trust_config" ("franchise_id", "start_date", "trust_state", "note", "created_by", "updated_by")
     SELECT $1::uuid, $2::date, d."trust_state", $4::text, $5::varchar, $5::varchar
     FROM "dash_core"."rate_defaults" d
     WHERE d."setup_id" = $3
       AND NOT EXISTS (SELECT 1 FROM "dash_core"."franchise_trust_config" t WHERE t."franchise_id" = $1::uuid)`,
    [franchiseId, startDate, rates.id, ratesNote, actor],
  );
  const trustCreated = Array.isArray(trustResult) ? trustResult.length > 0 : false;

  const rateResult = await manager.query(
    `INSERT INTO "dash_core"."franchise_rate_config"
       ("franchise_id", "rate_type", "start_date", "rate_pct", "charged_on", "note", "created_by", "updated_by")
     SELECT $1::uuid, x."rate_type", $2::date, x."rate_pct", x."charged_on", $4::text, $5::varchar, $5::varchar
     FROM "dash_core"."rate_defaults" d
     CROSS JOIN LATERAL (VALUES
       ('royalty'::varchar, d."royalty_pct", d."royalty_charged_on"),
       ('brand_fund'::varchar, d."brand_fund_pct", d."brand_fund_charged_on"),
       ('admin_fee'::varchar, d."admin_fee_pct", NULL::varchar)
     ) AS x("rate_type", "rate_pct", "charged_on")
     WHERE d."setup_id" = $3
       AND NOT EXISTS (
         SELECT 1 FROM "dash_core"."franchise_rate_config" r
         WHERE r."franchise_id" = $1::uuid AND r."rate_type" = x."rate_type"
       )`,
    [franchiseId, startDate, rates.id, ratesNote, actor],
  );
  const rateCreated = Array.isArray(rateResult) ? rateResult.length > 0 : false;

  const gsRows: { id: string }[] = await manager.query(
    `INSERT INTO "dash_core"."franchise_gs_config"
       ("franchise_id", "start_date", "enrolled", "per_reservation_fee", "flat_fee", "note", "created_by", "updated_by")
     SELECT $1::uuid, $2::date, d."enrolled", d."per_reservation_fee", d."flat_fee", $4::text, $5::varchar, $5::varchar
     FROM "dash_core"."gs_fee_defaults" d
     WHERE d."setup_id" = $3
       AND NOT EXISTS (SELECT 1 FROM "dash_core"."franchise_gs_config" g WHERE g."franchise_id" = $1::uuid)
     RETURNING "id"`,
    [franchiseId, startDate, guestService.id, `Seeded from the "${guestService.name}" guest service fee setup.`, actor],
  );
  const gsCreated = gsRows.length > 0;
  if (gsRows[0]) {
    await manager.query(
      `INSERT INTO "dash_core"."franchise_gs_config_sources" ("config_id", "source")
       SELECT $1::uuid, btrim(s."source") FROM "dash_core"."gs_fee_default_sources" s WHERE s."setup_id" = $2`,
      [gsRows[0].id, guestService.id],
    );
  }

  const sourceCount: { count: string }[] = await manager.query(`SELECT COUNT(*) as "count" FROM "dash_core"."reservation_sources" s WHERE s."is_active" = true`);
  const hasActiveSources = Number(sourceCount[0]?.count ?? 0) > 0;

  let gmfCreated = false;
  let gmfSkipped: 'no_active_sources' | null = null;

  if (!hasActiveSources) {
    gmfSkipped = 'no_active_sources';
  } else {
    const gmfRows: { id: string }[] = await manager.query(
      `INSERT INTO "dash_core"."franchise_gmf_config" ("franchise_id", "start_date", "note", "created_by", "updated_by")
       SELECT $1::uuid, $2::date, $3::text, $4::varchar, $4::varchar
       WHERE NOT EXISTS (SELECT 1 FROM "dash_core"."franchise_gmf_config" g WHERE g."franchise_id" = $1::uuid)
       RETURNING "id"`,
      [franchiseId, startDate, 'Seeded from Reservation Sources.', actor],
    );
    gmfCreated = gmfRows.length > 0;
    if (gmfRows[0]) {
      await manager.query(
        `INSERT INTO "dash_core"."franchise_gmf_config_sources"
           ("config_id", "source", "ota_commission_pct", "merchant_fee_pct", "commission_charged_on")
         SELECT $1::uuid, btrim(s."source"), s."ota_fee", s."merch_fee", s."ota_fee_charged_on"
         FROM "dash_core"."reservation_sources" s WHERE s."is_active" = true`,
        [gmfRows[0].id],
      );
    }
  }

  return { trustCreated, rateCreated, gsCreated, gmfCreated, gmfSkipped };
}

async function findFranchise(db: Queryable, franchiseId: string, organizationId: string) {
  const rows: { locationId: string; faSignedDate: string | null; corpFranchise: CorpFranchise | null }[] = await db.query(
    `SELECT l."id" AS "locationId", l."fa_signed_date"::text AS "faSignedDate", c."corp_franchise" AS "corpFranchise"
     FROM "dash_core"."franchise_configuration_master" c
     JOIN "dash_core"."locations" l ON l."franchise_id" = c."id"
     JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
     WHERE c."id" = $1 AND le."organization_id" = $2`,
    [franchiseId, organizationId],
  );
  if (!rows[0]) throw notFound('Franchise configuration not found');
  return rows[0];
}

async function listTrust(db: Queryable, franchiseId: string): Promise<TrustVersion[]> {
  const rows: Row[] = await db.query(
    `SELECT ${versionColumns}, v."trust_state" AS "trustState" FROM "dash_core"."franchise_trust_config" v WHERE v."franchise_id" = $1 ORDER BY v."start_date" DESC`,
    [franchiseId],
  );
  return markCurrent(rows.map((row) => ({ ...toVersion(row), trustState: Boolean(row.trustState) })));
}

type RawRate = Omit<RateVersion, 'isCurrent' | 'isScheduled' | 'versionNumber'> & { started: boolean };

async function listRates(db: Queryable, franchiseId: string, rateType?: RateType): Promise<RawRate[]> {
  const values: string[] = [franchiseId];
  if (rateType) values.push(rateType);
  const rows: Row[] = await db.query(
    `SELECT ${versionColumns}, v."rate_type" AS "rateType", v."rate_pct"::float8 AS "ratePct", v."charged_on" AS "chargedOn"
     FROM "dash_core"."franchise_rate_config" v
     WHERE v."franchise_id" = $1${rateType ? ' AND v."rate_type" = $2' : ''}
     ORDER BY v."start_date" DESC`,
    values,
  );
  return rows.map((row) => ({ ...toVersion(row), rateType: String(row.rateType) as RateType, ratePct: Number(row.ratePct), chargedOn: nullableString(row.chargedOn) as RateVersion['chargedOn'] }));
}

async function listGuestService(db: Queryable, franchiseId: string): Promise<GuestServiceVersion[]> {
  const rows: Row[] = await db.query(
    `SELECT ${versionColumns}, v."enrolled",
       v."per_reservation_fee"::float8 AS "perReservationFee", v."flat_fee"::float8 AS "flatFee",
       COALESCE((
         SELECT array_agg(btrim(s."source") ORDER BY btrim(s."source"))
         FROM "dash_core"."franchise_gs_config_sources" s WHERE s."config_id" = v."id"
       ), ARRAY[]::text[]) AS "sources"
     FROM "dash_core"."franchise_gs_config" v WHERE v."franchise_id" = $1 ORDER BY v."start_date" DESC`,
    [franchiseId],
  );
  return markCurrent(
    rows.map((row) => ({
      ...toVersion(row),
      enrolled: Boolean(row.enrolled),
      perReservationFee: nullableNumber(row.perReservationFee),
      flatFee: nullableNumber(row.flatFee),
      sources: Array.isArray(row.sources) ? row.sources.map(String) : [],
    })),
  );
}

async function listGmf(db: Queryable, franchiseId: string): Promise<GmfVersion[]> {
  const rows: Row[] = await db.query(
    `SELECT ${versionColumns},
       COALESCE((
         SELECT json_agg(json_build_object(
           'source', btrim(s."source"),
           'otaCommissionPct', s."ota_commission_pct"::float8,
           'merchantFeePct', s."merchant_fee_pct"::float8,
           'commissionChargedOn', s."commission_charged_on"
         ) ORDER BY btrim(s."source"))
         FROM "dash_core"."franchise_gmf_config_sources" s WHERE s."config_id" = v."id"
       ), '[]'::json) AS "sources"
     FROM "dash_core"."franchise_gmf_config" v WHERE v."franchise_id" = $1 ORDER BY v."start_date" DESC`,
    [franchiseId],
  );
  return markCurrent(rows.map((row) => ({ ...toVersion(row), sources: Array.isArray(row.sources) ? (row.sources as GmfSourceRow[]) : [] })));
}

function toMasterRecord(row: Row): ReservationSourceRecord {
  return {
    id: String(row.id),
    source: String(row.source),
    otaFee: Number(row.otaFee),
    merchFee: Number(row.merchFee),
    otaFeeChargedOn: String(row.otaFeeChargedOn) as ReservationSource['otaFeeChargedOn'],
    isActive: row.isActive === true,
    updatedAt: toIsoString(row.updatedAt),
  };
}

export async function assertCompleteSnapshot(db: Queryable, sources: GmfSourceRow[]): Promise<void> {
  const master: Row[] = await db.query(`SELECT lower(btrim("source")) AS "key", btrim("source") AS "source", "is_active" AS "isActive" FROM "dash_core"."reservation_sources" FOR SHARE`);
  const known = new Set(master.map((row) => String(row.key)));
  const given = new Set(sources.map((row) => row.source.trim().toLowerCase()));
  const unknown = sources.filter((row) => !known.has(row.source.trim().toLowerCase())).map((row) => row.source);
  if (unknown.length > 0) throw badRequest(`Not in the Reservation Sources master: ${unknown.join(', ')}.`, 'sources');
  const missing = master.filter((row) => row.isActive === true && !given.has(String(row.key))).map((row) => String(row.source));
  if (missing.length > 0) throw badRequest(`Every reservation source needs fee terms. Missing: ${missing.join(', ')}.`, 'sources');
}

async function listReservationSources(db: Queryable): Promise<ReservationSource[]> {
  const rows: Row[] = await db.query(
    `SELECT btrim(s."source") AS "source", s."ota_fee"::float8 AS "otaFee", s."merch_fee"::float8 AS "merchFee", s."ota_fee_charged_on" AS "otaFeeChargedOn"
     FROM "dash_core"."reservation_sources" s WHERE s."is_active" = true ORDER BY btrim(s."source")`,
  );
  return rows.map((row) => ({ source: String(row.source), otaFee: Number(row.otaFee), merchFee: Number(row.merchFee), otaFeeChargedOn: String(row.otaFeeChargedOn) as ReservationSource['otaFeeChargedOn'] }));
}

type RawVersion = Omit<VersionBase, 'isCurrent' | 'isScheduled' | 'versionNumber'> & { started: boolean };

function toVersion(row: Row): RawVersion {
  return {
    id: String(row.id),
    startDate: String(row.startDate),
    note: nullableString(row.note),
    started: Boolean(row.started),
    createdAt: toIsoString(row.createdAt),
    createdBy: nullableString(row.createdBy),
    updatedAt: toIsoString(row.updatedAt),
    updatedBy: nullableString(row.updatedBy),
  };
}

export function markCurrent<T extends { started?: boolean }>(rows: T[]): (Omit<T, 'started'> & { isCurrent: boolean; isScheduled: boolean; versionNumber: number })[] {
  let found = false;
  const result = rows.map(({ started, ...rest }, index) => {
    const isCurrent = Boolean(started) && !found;
    if (isCurrent) found = true;
    return { ...rest, isCurrent, isScheduled: !started, versionNumber: rows.length - index };
  });
  if (!found && result.length > 0) throw conflict('NO_CURRENT_VERSION', 'No active version found. At least one version must have started.');
  return result;
}

function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function validateVersionDate(startDate: string, _faSignedDate: string | null): void {
  const startDateObj = new Date(startDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (startDateObj < today) throw badRequest('Start date must be today or later', 'startDate');
}

function requireId(rows: { id: string }[]): string {
  if (!rows[0]?.id) throw new Error('Database did not return the created version');
  return rows[0].id;
}

async function requireUpdated(result: Promise<unknown>): Promise<void> {
  const [rows] = (await result) as [unknown[], number];
  if (!Array.isArray(rows) || rows.length === 0) throw notFound('Configuration version not found');
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505';
}

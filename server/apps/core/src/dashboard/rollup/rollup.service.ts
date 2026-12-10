import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { DashboardAuthenticatedUser, RollupPaginationQueryDto } from '@app/common';

type Row = Record<string, unknown>;

function notFound(message: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message });
}

function badRequest(message: string): RpcException {
  return new RpcException({ status: 400, code: 'VALIDATION_ERROR', message });
}

@Injectable()
export class RollupService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // ─── Source Types ────────────────────────────────────────────────────────

  async listSourceTypes(query?: RollupPaginationQueryDto) {
    const isAll = query?.all === true;
    const page = Math.max(1, query?.page ?? 1);
    let limit = Math.max(1, query?.limit ?? 5);

    const baseSql = `
      SELECT "id", "name", "is_active" AS "isActive", "created_by" AS "createdBy",
             "created_at" AS "createdAt", "updated_by" AS "updatedBy", "updated_at" AS "updatedAt"
      FROM "dash_core"."rollup_source_types"
    `;
    const whereClauses: string[] = [];
    const params: unknown[] = [];
    if (query?.search) {
      params.push(`%${query.search.toLowerCase()}%`);
      whereClauses.push(`lower("name") LIKE $${params.length}`);
    }
    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRes: Row[] = await this.dataSource.query(`SELECT COUNT(*)::int AS "total" FROM "dash_core"."rollup_source_types" ${whereSql}`, params);
    const total = Number(countRes[0]?.total ?? 0);
    const statsRes: Row[] = await this.dataSource.query(`
      SELECT COUNT(*)::int AS "total",
             COUNT(CASE WHEN "is_active" = true THEN 1 END)::int AS "active",
             COUNT(CASE WHEN "is_active" = false THEN 1 END)::int AS "inactive"
      FROM "dash_core"."rollup_source_types"
    `);

    if (isAll) limit = Math.max(total, 1);
    const offset = isAll ? 0 : (page - 1) * limit;
    const dataParams = [...params, limit, offset];
    const rows: Row[] = await this.dataSource.query(`${baseSql} ${whereSql} ORDER BY "name" ASC LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`, dataParams);

    return {
      items: rows, total, page, limit, totalPages: Math.ceil(total / limit) || 1,
      stats: { total: Number(statsRes[0]?.total ?? total), active: Number(statsRes[0]?.active ?? 0), inactive: Number(statsRes[0]?.inactive ?? 0) },
    };
  }

  listActiveSourceTypes(): Promise<Row[]> {
    return this.dataSource.query(`SELECT "id", "name", "is_active" AS "isActive" FROM "dash_core"."rollup_source_types" WHERE "is_active" = true ORDER BY "name" ASC`);
  }

  async createSourceType(input: { name: string }, actor: DashboardAuthenticatedUser): Promise<Row> {
    const name = input.name.trim();
    if (!name || name.length > 40) throw badRequest('Source type name must be 1–40 characters.');
    const dup: Row[] = await this.dataSource.query(`SELECT "id" FROM "dash_core"."rollup_source_types" WHERE lower("name") = lower($1)`, [name]);
    if (dup[0]) throw new RpcException({ status: 409, code: 'DUPLICATE_SOURCE_TYPE', message: `A source type named "${name}" already exists.` });
    const rows: Row[] = await this.dataSource.query(
      `INSERT INTO "dash_core"."rollup_source_types" ("name", "is_active", "created_by") VALUES ($1, true, $2)
       RETURNING "id", "name", "is_active" AS "isActive", "created_by" AS "createdBy", "created_at" AS "createdAt", "updated_by" AS "updatedBy", "updated_at" AS "updatedAt"`,
      [name, actor.oid],
    );
    await this.writeAudit(actor, 'CREATE', 'ROLLUP_SOURCE_TYPE', String(rows[0].id), null, rows[0]);
    return rows[0];
  }

  async updateSourceType(id: number, input: { name: string }, actor: DashboardAuthenticatedUser): Promise<Row> {
    const name = input.name.trim();
    if (!name || name.length > 40) throw badRequest('Source type name must be 1–40 characters.');
    const existing: Row[] = await this.dataSource.query(`SELECT * FROM "dash_core"."rollup_source_types" WHERE "id" = $1`, [id]);
    if (!existing[0]) throw notFound(`Source type #${id} not found.`);
    const dup: Row[] = await this.dataSource.query(`SELECT "id" FROM "dash_core"."rollup_source_types" WHERE lower("name") = lower($1) AND "id" <> $2`, [name, id]);
    if (dup[0]) throw new RpcException({ status: 409, code: 'DUPLICATE_SOURCE_TYPE', message: `A source type named "${name}" already exists.` });
    const rows: Row[] = await this.dataSource.query(
      `UPDATE "dash_core"."rollup_source_types" SET "name" = $1, "updated_by" = $2, "updated_at" = now() WHERE "id" = $3
       RETURNING "id", "name", "is_active" AS "isActive", "created_by" AS "createdBy", "created_at" AS "createdAt", "updated_by" AS "updatedBy", "updated_at" AS "updatedAt"`,
      [name, actor.oid, id],
    );
    await this.writeAudit(actor, 'UPDATE', 'ROLLUP_SOURCE_TYPE', String(id), existing[0], rows[0]);
    return rows[0];
  }

  async toggleSourceType(id: number, isActive: boolean, actor: DashboardAuthenticatedUser): Promise<Row> {
    const existing: Row[] = await this.dataSource.query(`SELECT * FROM "dash_core"."rollup_source_types" WHERE "id" = $1`, [id]);
    if (!existing[0]) throw notFound(`Source type #${id} not found.`);
    const rows: Row[] = await this.dataSource.query(
      `UPDATE "dash_core"."rollup_source_types" SET "is_active" = $1, "updated_by" = $2, "updated_at" = now() WHERE "id" = $3
       RETURNING "id", "name", "is_active" AS "isActive", "created_by" AS "createdBy", "created_at" AS "createdAt", "updated_by" AS "updatedBy", "updated_at" AS "updatedAt"`,
      [isActive, actor.oid, id],
    );
    await this.writeAudit(actor, isActive ? 'ACTIVATE' : 'DEACTIVATE', 'ROLLUP_SOURCE_TYPE', String(id), existing[0], rows[0]);
    return rows[0];
  }

  // ─── Reservation Sources ─────────────────────────────────────────────────

  async listSources(query?: RollupPaginationQueryDto) {
    const isAll = query?.all === true;
    const page = Math.max(1, query?.page ?? 1);
    let limit = Math.max(1, query?.limit ?? 5);

    const baseSql = `
      SELECT
        s."id"::text AS "id", s."id"::text AS "source_id",
        btrim(s."source") AS "name", btrim(s."source") AS "source",
        COALESCE(s."type", 'Other') AS "type", COALESCE(s."type", 'Other') AS "source_type",
        (CASE WHEN s."ota_fee" <= 1 THEN ROUND(s."ota_fee" * 100, 2) ELSE s."ota_fee" END)::float AS "ota",
        (CASE WHEN s."ota_fee" <= 1 THEN ROUND(s."ota_fee" * 100, 2) ELSE s."ota_fee" END)::float AS "ota_fee",
        s."ota_fee_charged_on" AS "basis", s."ota_fee_charged_on" AS "ota_fee_charged_on",
        (CASE WHEN s."merch_fee" <= 1 THEN ROUND(s."merch_fee" * 100, 2) ELSE s."merch_fee" END)::float AS "merchant",
        (CASE WHEN s."merch_fee" <= 1 THEN ROUND(s."merch_fee" * 100, 2) ELSE s."merch_fee" END)::float AS "merch_fee",
        s."use_host_fee" AS "host", s."use_host_fee" AS "use_host_channel_fee",
        COALESCE(s."track", '') AS "track", COALESCE(s."track", '') AS "track_source_id",
        s."is_active" AS "isActive",
        COUNT(m."guesty_source")::int AS "mapped", COUNT(m."guesty_source")::int AS "mapping_count",
        (s."source" IS NULL OR btrim(s."source") = '' OR s."type" IS NULL OR btrim(s."type") = '') AS "isMissingRequired",
        (s."source" IS NULL OR btrim(s."source") = '' OR s."type" IS NULL OR btrim(s."type") = '' OR COUNT(m."guesty_source") = 0) AS "needsAssignment"
      FROM "dash_core"."reservation_sources" s
      LEFT JOIN "dash_core"."rollup_source_mappings" m ON m."source_id" = s."id"
    `;
    const whereClauses: string[] = [];
    const params: unknown[] = [];
    if (query?.search) {
      params.push(`%${query.search.toLowerCase()}%`);
      whereClauses.push(`(lower(btrim(s."source")) LIKE $${params.length} OR lower(COALESCE(s."type", '')) LIKE $${params.length})`);
    }
    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRes: Row[] = await this.dataSource.query(`SELECT COUNT(DISTINCT s."id")::int AS "total" FROM "dash_core"."reservation_sources" s ${whereSql}`, params);
    const total = Number(countRes[0]?.total ?? 0);
    const statsRes: Row[] = await this.dataSource.query(`
      SELECT COUNT(DISTINCT s."id")::int AS "total",
             COUNT(DISTINCT CASE WHEN s."type" = 'OTA' THEN s."id" END)::int AS "ota",
             COUNT(DISTINCT CASE WHEN s."type" = 'Direct' THEN s."id" END)::int AS "direct",
             COUNT(DISTINCT CASE WHEN (s."type" NOT IN ('OTA', 'Direct') OR s."type" IS NULL) THEN s."id" END)::int AS "other"
      FROM "dash_core"."reservation_sources" s
    `);

    if (isAll) limit = Math.max(total, 1);
    const offset = isAll ? 0 : (page - 1) * limit;
    const dataParams = [...params, limit, offset];
    const rows: Row[] = await this.dataSource.query(`${baseSql} ${whereSql} GROUP BY s."id" ORDER BY btrim(s."source") ASC LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`, dataParams);

    return {
      items: rows, total, page, limit, totalPages: Math.ceil(total / limit) || 1,
      stats: { total: Number(statsRes[0]?.total ?? total), ota: Number(statsRes[0]?.ota ?? 0), direct: Number(statsRes[0]?.direct ?? 0), other: Number(statsRes[0]?.other ?? 0) },
    };
  }

  async createSource(
    input: { name: string; type: string; otaFee?: number; feeBasis?: string; merchantFee?: number; useHostFee?: boolean; track?: string | null },
    actor: DashboardAuthenticatedUser,
  ): Promise<Row> {
    const name = input.name.trim();
    if (!name || name.length > 30) throw badRequest('Source name must be 1–30 characters.');
    const dup: Row[] = await this.dataSource.query(`SELECT "id" FROM "dash_core"."reservation_sources" WHERE lower(btrim("source")) = lower($1)`, [name]);
    if (dup[0]) throw new RpcException({ status: 409, code: 'DUPLICATE_SOURCE', message: `A source named "${name}" already exists.` });

    const rawOta = input.otaFee ?? 0;
    const otaFraction = rawOta > 1 ? rawOta / 100 : rawOta;
    const rawMerch = input.merchantFee ?? 0;
    const merchFraction = rawMerch > 1 ? rawMerch / 100 : rawMerch;

    const rows: Row[] = await this.dataSource.query(
      `INSERT INTO "dash_core"."reservation_sources"
         ("source", "type", "ota_fee", "merch_fee", "ota_fee_charged_on", "use_host_fee", "track", "is_active", "updated_by")
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8)
       RETURNING "id"::text AS "id", btrim("source") AS "name", COALESCE("type", 'Other') AS "type",
         (CASE WHEN "ota_fee" <= 1 THEN ROUND("ota_fee" * 100, 2) ELSE "ota_fee" END)::float AS "ota",
         "ota_fee_charged_on" AS "basis",
         (CASE WHEN "merch_fee" <= 1 THEN ROUND("merch_fee" * 100, 2) ELSE "merch_fee" END)::float AS "merchant",
         "use_host_fee" AS "host", COALESCE("track", '') AS "track", "is_active" AS "isActive"`,
      [name, input.type || 'Other', otaFraction, merchFraction, input.feeBasis || 'sub_total', input.useHostFee ?? false, input.track?.trim() || null, actor.oid],
    );
    await this.writeAudit(actor, 'CREATE', 'RESERVATION_SOURCE', rows[0].id as string, null, rows[0]);
    return { ...rows[0], mapped: 0 };
  }

  async updateSource(
    id: string,
    input: { type?: string; track?: string | null; otaFee?: number; feeBasis?: string; merchantFee?: number; useHostFee?: boolean },
    actor: DashboardAuthenticatedUser,
  ): Promise<Row> {
    const existing: Row[] = await this.dataSource.query(`SELECT * FROM "dash_core"."reservation_sources" WHERE "id" = $1::uuid`, [id]);
    if (!existing[0]) throw notFound(`Source ${id} not found.`);

    let otaFraction: number | undefined;
    if (input.otaFee !== undefined) otaFraction = input.otaFee > 1 ? input.otaFee / 100 : input.otaFee;
    let merchFraction: number | undefined;
    if (input.merchantFee !== undefined) merchFraction = input.merchantFee > 1 ? input.merchantFee / 100 : input.merchantFee;

    const rows: Row[] = await this.dataSource.query(
      `UPDATE "dash_core"."reservation_sources"
       SET "type" = COALESCE($1, "type"), "track" = $2,
           "ota_fee" = COALESCE($5, "ota_fee"), "ota_fee_charged_on" = COALESCE($6, "ota_fee_charged_on"),
           "merch_fee" = COALESCE($7, "merch_fee"), "use_host_fee" = COALESCE($8, "use_host_fee"),
           "updated_by" = $3, "updated_at" = now()
       WHERE "id" = $4::uuid
       RETURNING "id"::text AS "id", btrim("source") AS "name", COALESCE("type", 'Other') AS "type",
         (CASE WHEN "ota_fee" <= 1 THEN ROUND("ota_fee" * 100, 2) ELSE "ota_fee" END)::float AS "ota",
         "ota_fee_charged_on" AS "basis",
         (CASE WHEN "merch_fee" <= 1 THEN ROUND("merch_fee" * 100, 2) ELSE "merch_fee" END)::float AS "merchant",
         "use_host_fee" AS "host", COALESCE("track", '') AS "track", "is_active" AS "isActive"`,
      [
        input.type ?? null,
        input.track !== undefined ? input.track?.trim() || null : existing[0].track,
        actor.oid,
        id,
        otaFraction ?? null,
        input.feeBasis ?? null,
        merchFraction ?? null,
        input.useHostFee !== undefined ? input.useHostFee : null,
      ],
    );
    await this.writeAudit(actor, 'UPDATE', 'RESERVATION_SOURCE', id, existing[0], rows[0]);
    return rows[0];
  }

  // ─── Source Mappings ─────────────────────────────────────────────────────

  async listMappings(query?: RollupPaginationQueryDto) {
    const isAll = query?.all === true;
    const page = Math.max(1, query?.page ?? 1);
    let limit = Math.max(1, query?.limit ?? 5);

    let hasReservations = false;
    try {
      const regCheck: Row[] = await this.dataSource.query(`SELECT to_regclass('dash_core.reservations') AS "tbl"`);
      hasReservations = Boolean(regCheck[0]?.tbl);
    } catch {
      hasReservations = false;
    }

    const resSourcesCte = hasReservations
      ? `res_sources AS (
          SELECT btrim("source") AS "guesty_source", COUNT(*)::int AS "reservation_count"
          FROM "dash_core".reservations
          WHERE "source" IS NOT NULL AND btrim("source") <> ''
          GROUP BY btrim("source")
        ),`
      : `res_sources AS (SELECT NULL::text AS "guesty_source", 0::int AS "reservation_count" WHERE 1 = 0),`;

    const baseCte = `
      WITH ${resSourcesCte}
      combined_mappings AS (
        SELECT
          COALESCE(m."guesty_source", r."guesty_source") AS "guesty",
          m."source_id"::text AS "sourceId",
          m."cash_days" AS "days",
          COALESCE(r."reservation_count", m."reservation_count", 0)::int AS "count",
          (m."source_id" IS NULL OR lower(btrim(COALESCE(s."source", ''))) = 'unassigned') AS "isOrphan",
          COALESCE(s."source", 'Unassigned') AS "standardSource"
        FROM "dash_core"."rollup_source_mappings" m
        FULL OUTER JOIN res_sources r ON lower(btrim(m."guesty_source")) = lower(btrim(r."guesty_source"))
        LEFT JOIN "dash_core"."reservation_sources" s ON s."id" = m."source_id"
      )
    `;

    const whereClauses: string[] = [];
    const params: unknown[] = [];
    if (query?.filter === 'needs_review') whereClauses.push(`"isOrphan" = true`);
    else if (query?.filter === 'mapped') whereClauses.push(`"isOrphan" = false`);
    if (query?.search) {
      params.push(`%${query.search.toLowerCase()}%`);
      whereClauses.push(`(lower("guesty") LIKE $${params.length} OR lower("standardSource") LIKE $${params.length})`);
    }
    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRes: Row[] = await this.dataSource.query(`${baseCte} SELECT COUNT(*)::int AS "total" FROM combined_mappings ${whereSql}`, params);
    const total = Number(countRes[0]?.total ?? 0);
    const statsRes: Row[] = await this.dataSource.query(`
      ${baseCte}
      SELECT COUNT(*)::int AS "total",
             COUNT(CASE WHEN "isOrphan" = false THEN 1 END)::int AS "mapped",
             COUNT(CASE WHEN "isOrphan" = true THEN 1 END)::int AS "unmapped"
      FROM combined_mappings
    `);
    const totalAll = Number(statsRes[0]?.total ?? 0);
    const mappedAll = Number(statsRes[0]?.mapped ?? 0);
    const unmappedAll = Number(statsRes[0]?.unmapped ?? 0);
    const coveragePct = totalAll > 0 ? Math.round((mappedAll / totalAll) * 100) : 100;

    if (isAll) limit = Math.max(total, 1);
    const offset = isAll ? 0 : (page - 1) * limit;
    const dataParams = [...params, limit, offset];
    const rows: Row[] = await this.dataSource.query(
      `${baseCte} SELECT * FROM combined_mappings ${whereSql} ORDER BY "isOrphan" DESC, "count" DESC, "guesty" ASC LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );

    return { items: rows, total, page, limit, totalPages: Math.ceil(total / limit) || 1, stats: { total: totalAll, mapped: mappedAll, unmapped: unmappedAll, coveragePct } };
  }

  async createMapping(input: { guestySource: string; sourceId: string; cashDays?: number | null }, actor: DashboardAuthenticatedUser): Promise<Row> {
    const guesty = input.guestySource.trim();
    if (!guesty) throw badRequest('Guesty source string is required.');
    const dup: Row[] = await this.dataSource.query(`SELECT "guesty_source" FROM "dash_core"."rollup_source_mappings" WHERE lower(btrim("guesty_source")) = lower(btrim($1))`, [guesty]);
    if (dup[0]) throw new RpcException({ status: 409, code: 'DUPLICATE_MAPPING', message: `A mapping for "${guesty}" already exists.` });

    const src: Row[] = await this.dataSource.query(`SELECT "id" FROM "dash_core"."reservation_sources" WHERE "id" = $1::uuid`, [input.sourceId]);
    if (!src[0]) throw notFound(`Reservation source ${input.sourceId} not found.`);

    let resCount = 0;
    try {
      const countRes: Row[] = await this.dataSource.query(`SELECT COUNT(*)::int AS "cnt" FROM "dash_core".reservations WHERE lower(btrim("source")) = lower(btrim($1))`, [guesty]);
      resCount = Number(countRes[0]?.cnt ?? 0);
    } catch {
      resCount = 0;
    }

    const rows: Row[] = await this.dataSource.query(
      `INSERT INTO "dash_core"."rollup_source_mappings" ("guesty_source", "source_id", "cash_days", "reservation_count", "created_by", "created_at", "updated_by", "updated_at")
       VALUES ($1, $2::uuid, $3, $4, $5, now(), $5, now())
       ON CONFLICT ("guesty_source") DO UPDATE SET
         "source_id" = EXCLUDED."source_id", "cash_days" = EXCLUDED."cash_days",
         "reservation_count" = GREATEST("dash_core"."rollup_source_mappings"."reservation_count", EXCLUDED."reservation_count"),
         "updated_by" = EXCLUDED."updated_by", "updated_at" = now()
       RETURNING "guesty_source" AS "guesty", "source_id"::text AS "sourceId", "cash_days" AS "days", "reservation_count" AS "count"`,
      [guesty, input.sourceId, input.cashDays ?? null, resCount, actor.oid],
    );
    await this.writeAudit(actor, 'CREATE', 'ROLLUP_MAPPING', guesty, null, rows[0]);
    return rows[0];
  }

  async updateMapping(guestySource: string, input: { sourceId: string; cashDays?: number | null }, actor: DashboardAuthenticatedUser): Promise<Row> {
    const guesty = guestySource.trim();
    if (!guesty) throw badRequest('Guesty source string is required.');
    const src: Row[] = await this.dataSource.query(`SELECT "id" FROM "dash_core"."reservation_sources" WHERE "id" = $1::uuid`, [input.sourceId]);
    if (!src[0]) throw notFound(`Reservation source ${input.sourceId} not found.`);

    const existing: Row[] = await this.dataSource.query(`SELECT * FROM "dash_core"."rollup_source_mappings" WHERE lower(btrim("guesty_source")) = lower(btrim($1))`, [guesty]);
    let rows: Row[];
    if (existing[0]) {
      rows = await this.dataSource.query(
        `UPDATE "dash_core"."rollup_source_mappings" SET "source_id" = $1::uuid, "cash_days" = $2, "updated_by" = $3, "updated_at" = now()
         WHERE lower(btrim("guesty_source")) = lower(btrim($4))
         RETURNING "guesty_source" AS "guesty", "source_id"::text AS "sourceId", "cash_days" AS "days", "reservation_count" AS "count"`,
        [input.sourceId, input.cashDays ?? null, actor.oid, guesty],
      );
      await this.writeAudit(actor, 'UPDATE', 'ROLLUP_MAPPING', guesty, existing[0], rows[0]);
    } else {
      let resCount = 0;
      try {
        const countRes: Row[] = await this.dataSource.query(`SELECT COUNT(*)::int AS "cnt" FROM "dash_core".reservations WHERE lower(btrim("source")) = lower(btrim($1))`, [guesty]);
        resCount = Number(countRes[0]?.cnt ?? 0);
      } catch {
        resCount = 0;
      }
      rows = await this.dataSource.query(
        `INSERT INTO "dash_core"."rollup_source_mappings" ("guesty_source", "source_id", "cash_days", "reservation_count", "created_by", "created_at", "updated_by", "updated_at")
         VALUES ($1, $2::uuid, $3, $4, $5, now(), $5, now())
         ON CONFLICT ("guesty_source") DO UPDATE SET
           "source_id" = EXCLUDED."source_id", "cash_days" = EXCLUDED."cash_days",
           "reservation_count" = GREATEST("dash_core"."rollup_source_mappings"."reservation_count", EXCLUDED."reservation_count"),
           "updated_by" = EXCLUDED."updated_by", "updated_at" = now()
         RETURNING "guesty_source" AS "guesty", "source_id"::text AS "sourceId", "cash_days" AS "days", "reservation_count" AS "count"`,
        [guesty, input.sourceId, input.cashDays ?? null, resCount, actor.oid],
      );
      await this.writeAudit(actor, 'CREATE', 'ROLLUP_MAPPING', guesty, null, rows[0]);
    }
    return rows[0];
  }

  private async writeAudit(actor: DashboardAuthenticatedUser, action: string, resourceType: string, resourceId: string, before: Row | null, after: Row, ip?: string): Promise<void> {
    try {
      await this.dataSource.query(
        `INSERT INTO "dash_core"."audit_logs" ("actor_id", "action", "resource_type", "resource_id", "before", "after", "ip") VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [actor.oid, action, resourceType, resourceId, before ? JSON.stringify(before) : null, JSON.stringify(after), ip ?? null],
      );
    } catch {
      // Audit failures must never break the main operation
    }
  }
}

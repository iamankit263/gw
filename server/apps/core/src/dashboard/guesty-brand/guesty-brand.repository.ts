import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { autoPopulateFields, type AutoPopulateField } from '@app/common';
import type { BrandDetails, BrandRecord, FieldSource, LocationContext, OverviewLocation } from './guesty-brand.types.js';

type Row = Record<string, unknown>;

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

const locationColumns: Record<AutoPopulateField, string> = {
  address: 'address',
  city: 'city',
  state: 'state',
  country: 'country',
  postalCode: 'postal_code',
};

/** dash_core.account_brands is the local stand-in for what an external Guesty extraction pipeline would own. */
const brandSelect = `
  SELECT ab."id"::text AS "id", ab."account_id"::text AS "accountId",
         a."name" AS "accountName", a."external_id"::text AS "accountExternalId",
         ab."name", ab."external_id"::text AS "externalId",
         ab."address_street" AS "street", ab."address_full" AS "full", ab."address_city" AS "city",
         ab."address_state" AS "state", ab."address_country" AS "country", ab."address_zipcode"::text AS "postalCode",
         ab."email", ab."phone_number" AS "phone",
         (d."brand_id" IS NOT NULL) AS "isDefault",
         m."location_id" AS "mappedLocationId", ml."name" AS "mappedLocationName", ml."code" AS "mappedLocationCode"
    FROM "dash_core"."account_brands" ab
    LEFT JOIN "dash_core"."accounts" a ON a."id" = ab."account_id"
    LEFT JOIN "dash_core"."account_default_brands" d ON d."brand_id" = ab."id"
    LEFT JOIN "dash_core"."account_brand_locations" m ON m."brand_id" = ab."id"
    LEFT JOIN "dash_core"."locations" ml ON ml."id" = m."location_id"
`;

const text = (value: unknown): string | undefined => {
  const result = nullableString(value)?.trim();
  return result || undefined;
};

function toBrand(row: Row): BrandRecord {
  const details: BrandDetails = {};
  const set = <K extends keyof BrandDetails>(key: K, value: string | undefined) => {
    if (value) details[key] = value;
  };
  set('address', text(row.street) ?? text(row.full));
  set('city', text(row.city));
  set('state', text(row.state));
  set('country', text(row.country));
  set('postalCode', text(row.postalCode));
  set('email', text(row.email));
  set('phone', text(row.phone));
  return {
    id: String(row.id),
    accountId: String(row.accountId),
    accountName: nullableString(row.accountName),
    accountExternalId: nullableString(row.accountExternalId),
    name: String(row.name ?? row.externalId ?? row.id),
    externalId: nullableString(row.externalId),
    isDefault: row.isDefault === true,
    details,
    mappedLocationId: nullableString(row.mappedLocationId),
    mappedLocationName: nullableString(row.mappedLocationName),
    mappedLocationCode: nullableString(row.mappedLocationCode),
  };
}

@Injectable()
export class GuestyBrandRepository {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  async listBrands(): Promise<BrandRecord[]> {
    const rows: Row[] = await this.database.query(`${brandSelect} ORDER BY lower(ab."name"), ab."id"`);
    return rows.map(toBrand);
  }

  async findBrand(brandId: string): Promise<BrandRecord | null> {
    const rows: Row[] = await this.database.query(`${brandSelect} WHERE ab."id"::text = $1`, [brandId]);
    return rows[0] ? toBrand(rows[0]) : null;
  }

  async accountsWithoutBrands(): Promise<{ id: string; externalId: string | null; name: string | null }[]> {
    const rows: Row[] = await this.database.query(
      `SELECT a."id"::text AS "id", a."external_id"::text AS "externalId", a."name"
         FROM "dash_core"."accounts" a
        WHERE NOT EXISTS (SELECT 1 FROM "dash_core"."account_brands" ab WHERE ab."account_id" = a."id")
        ORDER BY a."id"`,
    );
    return rows.map((row) => ({ id: String(row.id), externalId: nullableString(row.externalId), name: nullableString(row.name) }));
  }

  async listLocations(organizationId: string): Promise<OverviewLocation[]> {
    const rows: Row[] = await this.database.query(
      `SELECT l."id", l."name", l."code", l."is_active" AS "isActive",
              (SELECT ab."account_id"::text FROM "dash_core"."account_brand_locations" m JOIN "dash_core"."account_brands" ab ON ab."id" = m."brand_id"
                WHERE m."location_id" = l."id" ORDER BY m."created_at" LIMIT 1) AS "accountId",
              (SELECT count(*) FROM "dash_core"."account_brand_locations" m WHERE m."location_id" = l."id")::int AS "brandCount"
         FROM "dash_core"."locations" l JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
        WHERE le."organization_id" = $1
        ORDER BY lower(l."name"), l."id"`,
      [organizationId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      code: String(row.code),
      isActive: row.isActive === true,
      accountId: nullableString(row.accountId),
      brandCount: Number(row.brandCount),
    }));
  }

  async locationContext(locationId: string, organizationId: string): Promise<LocationContext | null> {
    const rows: Row[] = await this.database.query(
      `SELECT l."id", l."name", l."address", l."city", l."state", l."country", l."postal_code" AS "postalCode",
              (SELECT ab."account_id"::text FROM "dash_core"."account_brand_locations" m JOIN "dash_core"."account_brands" ab ON ab."id" = m."brand_id"
                WHERE m."location_id" = l."id" ORDER BY m."created_at" LIMIT 1) AS "accountId"
         FROM "dash_core"."locations" l JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
        WHERE l."id" = $1 AND le."organization_id" = $2`,
      [locationId, organizationId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      name: String(row.name),
      accountId: nullableString(row.accountId),
      values: Object.fromEntries(autoPopulateFields.map((field) => [field, nullableString(row[field])])) as LocationContext['values'],
    };
  }

  async mappedBrands(locationId: string): Promise<BrandRecord[]> {
    const rows: Row[] = await this.database.query(`${brandSelect} WHERE m."location_id" = $1 ORDER BY m."created_at", ab."id"`, [locationId]);
    return rows.map(toBrand);
  }

  async mappedBrandCount(locationId: string): Promise<number> {
    const rows: Row[] = await this.database.query(`SELECT count(*)::int AS "count" FROM "dash_core"."account_brand_locations" WHERE "location_id" = $1`, [locationId]);
    return Number(rows[0]?.count ?? 0);
  }

  async mapBrand(brandId: string, locationId: string, actor: string): Promise<void> {
    try {
      await this.database.query(
        `INSERT INTO "dash_core"."account_brand_locations" ("brand_id", "location_id", "created_by") SELECT ab."id", $2::uuid, $3::text FROM "dash_core"."account_brands" ab WHERE ab."id"::text = $1`,
        [brandId, locationId, actor],
      );
    } catch (error) {
      throw translateMappingError(error);
    }
  }

  async moveBrand(brandId: string, locationId: string, actor: string): Promise<void> {
    try {
      await this.database.query(`UPDATE "dash_core"."account_brand_locations" SET "location_id" = $2, "created_by" = $3, "created_at" = now() WHERE "brand_id"::text = $1`, [brandId, locationId, actor]);
    } catch (error) {
      throw translateMappingError(error);
    }
  }

  async unmapBrand(brandId: string): Promise<void> {
    await this.database.query(`DELETE FROM "dash_core"."account_brand_locations" WHERE "brand_id"::text = $1`, [brandId]);
  }

  async setDefaultBrand(accountId: string, brandId: string, actor: string): Promise<void> {
    await this.database.query(
      `INSERT INTO "dash_core"."account_default_brands" ("account_id", "brand_id", "set_by")
       SELECT $1::bigint, ab."id", $3::text FROM "dash_core"."account_brands" ab WHERE ab."id"::text = $2
       ON CONFLICT ("account_id") DO UPDATE SET "brand_id" = EXCLUDED."brand_id", "set_by" = EXCLUDED."set_by", "set_at" = now()`,
      [accountId, brandId, actor],
    );
  }

  async fieldSources(locationId: string): Promise<Partial<Record<AutoPopulateField, FieldSource>>> {
    const rows: Row[] = await this.database.query(`SELECT "field", "source" FROM "dash_core"."location_field_sources" WHERE "location_id" = $1`, [locationId]);
    return Object.fromEntries(rows.map((row) => [String(row.field), row.source as FieldSource]));
  }

  async applyBrandValues(locationId: string, brandId: string, values: Partial<Record<AutoPopulateField, string>>): Promise<void> {
    const entries = Object.entries(values) as [AutoPopulateField, string][];
    if (entries.length === 0) return;
    await this.database.transaction(async (manager: EntityManager) => {
      const assignments = entries.map(([field], index) => `"${locationColumns[field]}" = $${index + 2}`);
      await manager.query(`UPDATE "dash_core"."locations" SET ${assignments.join(', ')}, "updated_at" = now() WHERE "id" = $1`, [locationId, ...entries.map(([, value]) => value)]);
      for (const [field] of entries) {
        await manager.query(
          `INSERT INTO "dash_core"."location_field_sources" ("location_id", "field", "source", "brand_id")
           SELECT $1::uuid, $2::text, 'guesty', ab."id" FROM "dash_core"."account_brands" ab WHERE ab."id"::text = $3
           ON CONFLICT ("location_id", "field") DO UPDATE SET "source" = 'guesty', "brand_id" = EXCLUDED."brand_id", "updated_at" = now()`,
          [locationId, field, brandId],
        );
      }
    });
  }

  async markOverridden(locationId: string, fields: AutoPopulateField[]): Promise<void> {
    if (fields.length === 0) return;
    await this.database.query(
      `UPDATE "dash_core"."location_field_sources" SET "source" = 'user', "updated_at" = now() WHERE "location_id" = $1 AND "field" = ANY($2::text[]) AND "source" = 'guesty'`,
      [locationId, fields],
    );
  }

  async writeAudit(actorId: string, action: string, resourceId: string, before: unknown, after: unknown): Promise<void> {
    await this.database.query(
      `INSERT INTO "dash_core"."audit_logs" ("actor_id", "action", "resource_type", "resource_id", "before", "after") VALUES ($1, $2, 'LOCATION_BRAND', $3, $4::jsonb, $5::jsonb)`,
      [actorId, action, resourceId, JSON.stringify(before), JSON.stringify(after)],
    );
  }
}

function translateMappingError(error: unknown): unknown {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    if (code === '23505') return new RpcException({ status: 409, code: 'BRAND_ALREADY_MAPPED', message: 'This brand is already mapped to a location' });
    if (code === '23514') return new RpcException({ status: 400, code: 'BRAND_ACCOUNT_MISMATCH', message: 'A location can only hold brands from one account' });
    if (code === '23503') return new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Brand or location not found' });
  }
  return error;
}

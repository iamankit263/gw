import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

const sections = ['configuration', 'agreement', 'contact-finance', 'market', 'operations-setup', 'systems-links', 'resale-exit'] as const;

function sectionKey(section: string): string {
  if (!sections.includes(section as (typeof sections)[number])) {
    throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Profile section not found' });
  }
  return `profile:${section}`;
}

@Injectable()
export class LocationProfileRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async get(locationId: string, organizationId: string, section: string): Promise<{ notes: string }> {
    const key = sectionKey(section);
    const rows: { notes: string | null }[] = await this.dataSource.query(
      `SELECT c."settings" ->> $3 AS "notes" FROM "dash_core"."locations" l
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       LEFT JOIN "dash_core"."franchise_configuration_master" c ON c."id" = l."franchise_id"
       WHERE l."id" = $1 AND le."organization_id" = $2`,
      [locationId, organizationId, key],
    );
    if (!rows[0]) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Location not found' });
    return { notes: rows[0].notes ?? '' };
  }

  async save(locationId: string, organizationId: string, section: string, notes: string): Promise<{ notes: string }> {
    const key = sectionKey(section);
    return this.dataSource.transaction(async (manager) => {
      const rows: { franchiseId: string | null }[] = await manager.query(
        `SELECT l."franchise_id" AS "franchiseId" FROM "dash_core"."locations" l
         JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
         WHERE l."id" = $1 AND le."organization_id" = $2 FOR UPDATE OF l`,
        [locationId, organizationId],
      );
      if (!rows[0]) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Location not found' });
      let franchiseId = rows[0].franchiseId;
      if (!franchiseId) {
        const created: { id: string }[] = await manager.query(
          'INSERT INTO "dash_core"."franchise_configuration_master" DEFAULT VALUES RETURNING "id"',
        );
        franchiseId = created[0]?.id;
        if (!franchiseId) throw new Error('Database did not return the franchise configuration');
        await manager.query('UPDATE "dash_core"."locations" SET "franchise_id" = $1 WHERE "id" = $2', [franchiseId, locationId]);
      }
      await manager.query(
        `UPDATE "dash_core"."franchise_configuration_master"
         SET "settings" = jsonb_set("settings", ARRAY[$2]::text[], to_jsonb($3::text), true), "updated_at" = now()
         WHERE "id" = $1`,
        [franchiseId, key, notes],
      );
      return { notes };
    });
  }
}

import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DASHBOARD_CORE_PATTERNS, type CreateAccountMappingDto, type DashboardAuthenticatedUser, type UpdateAccountMappingDto } from '@app/common';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };
type AccountMapping = {
  id: string;
  organizationId: string;
  locationId: string;
  locationName: string;
  legalEntityName: string;
  sourceAccount: string;
  mappedGlAccount: string | null;
  status: string;
};

const selectMapping = `
  am."id"::text AS "id",
  am."organization_id"::text AS "organizationId",
  am."location_id"::text AS "locationId",
  l."name" AS "locationName",
  le."name" AS "legalEntityName",
  am."source_account" AS "sourceAccount",
  am."mapped_gl_account" AS "mappedGlAccount",
  am."status"
`;

function requireOrganization(user: DashboardAuthenticatedUser): string {
  if (!user.organizationId) throw new Error('DashboardAuthGuard must attach an organizationId for this route');
  return user.organizationId;
}

function notFound(message = 'Account mapping not found'): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message });
}

@Controller()
export class AccountMappingController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_LIST)
  list(@Payload() { user }: WithUser) {
    return this.dataSource.query(
      `SELECT ${selectMapping}
       FROM "dash_core"."account_mappings" am
       JOIN "dash_core"."locations" l ON l."id" = am."location_id"
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE am."organization_id" = $1
       ORDER BY am."id"`,
      [requireOrganization(user)],
    );
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_GET)
  async get(@Payload() { id, user }: WithUser<{ id: string }>) {
    const mapping = await this.findOne(id, requireOrganization(user));
    if (!mapping) throw notFound();
    return mapping;
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_CREATE)
  async create(@Payload() { dto, user }: WithUser<{ dto: CreateAccountMappingDto }>) {
    const organizationId = requireOrganization(user);
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `INSERT INTO "dash_core"."account_mappings"
         ("organization_id", "location_id", "source_account", "mapped_gl_account", "status")
       SELECT $1, l."id", $3, $4, $5
       FROM "dash_core"."locations" l
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE l."id" = $2 AND le."organization_id" = $1
       RETURNING "id"::text AS "id"`,
      [organizationId, dto.locationId, dto.sourceAccount, dto.mappedGlAccount ?? null, dto.status],
    );
    if (!rows[0]) throw notFound('Location not found');
    return this.findOne(rows[0].id, organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_UPDATE)
  async update(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateAccountMappingDto }>) {
    const organizationId = requireOrganization(user);
    const current = await this.findOne(id, organizationId);
    if (!current) throw notFound();
    if (Object.keys(dto).length === 0) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Provide at least one field to update' });
    }
    if (dto.locationId) {
      const locations: Array<{ id: string }> = await this.dataSource.query(
        `SELECT l."id"::text AS "id"
         FROM "dash_core"."locations" l
         JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
         WHERE l."id" = $1 AND le."organization_id" = $2`,
        [dto.locationId, organizationId],
      );
      if (!locations[0]) throw notFound('Location not found');
    }
    const columns: Record<keyof UpdateAccountMappingDto, string> = {
      locationId: 'location_id',
      sourceAccount: 'source_account',
      mappedGlAccount: 'mapped_gl_account',
      status: 'status',
    };
    const entries = Object.entries(dto) as [keyof UpdateAccountMappingDto, unknown][];
    const assignments = entries.map(([key], index) => `"${columns[key]}" = $${index + 1}`);
    assignments.push('"updated_at" = now()');
    const values = entries.map(([, value]) => value);
    values.push(id, organizationId);
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `UPDATE "dash_core"."account_mappings"
       SET ${assignments.join(', ')}
       WHERE "id" = $${values.length - 1} AND "organization_id" = $${values.length}
       RETURNING "id"::text AS "id"`,
      values,
    );
    if (!rows[0]) throw notFound();
    return this.findOne(id, organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_DELETE)
  async delete(@Payload() { id, user }: WithUser<{ id: string }>) {
    const rows: Array<{ id: string }> = await this.dataSource.query(
      'DELETE FROM "dash_core"."account_mappings" WHERE "id" = $1 AND "organization_id" = $2 RETURNING "id"::text AS "id"',
      [id, requireOrganization(user)],
    );
    if (!rows[0]) throw notFound();
    return { deleted: true };
  }

  private async findOne(id: string, organizationId: string): Promise<AccountMapping | null> {
    const rows: AccountMapping[] = await this.dataSource.query(
      `SELECT ${selectMapping}
       FROM "dash_core"."account_mappings" am
       JOIN "dash_core"."locations" l ON l."id" = am."location_id"
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE am."id" = $1 AND am."organization_id" = $2`,
      [id, organizationId],
    );
    return rows[0] ?? null;
  }
}

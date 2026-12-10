import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { DashboardAuthenticatedUser } from '@app/common';

type RbacRow = Record<string, unknown>;

@Injectable()
export class RbacService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listRoles(actorId?: string): Promise<RbacRow[]> {
    const scope = actorId ? await this.getActorScope(actorId) : null;
    const values: unknown[] = [];
    const scopeFilter = scope?.legalEntityId
      ? `AND (r."scope_type" = 'PLATFORM' OR (
          r."legal_entity_id" = $${values.push(scope.legalEntityId)}
          AND r."location_ids" && $${values.push(scope.locationIds)}::uuid[]
        ))`
      : '';
    return this.dataSource.query(
      `
      SELECT r."id", r."name", r."description", r."is_system_role" AS "isSystemRole",
             r."scope_type" AS "scopeType", r."organization_id" AS "organizationId",
             r."legal_entity_id" AS "legalEntityId", r."is_template" AS "isTemplate",
             r."is_active" AS "isActive", r."created_at" AS "createdAt",
             r."updated_at" AS "updatedAt",
             r."location_ids" AS "locationIds",
             cardinality(r."location_ids") AS "locationCount"
      FROM "dash_core"."roles" r
      WHERE r."is_active" = true ${scopeFilter}
      ORDER BY r."created_at" DESC, r."id" DESC
    `,
      values,
    );
  }

  async createRole(
    input: { name: string; description?: string | null; scopeType: 'PLATFORM' | 'ENTITY'; legalEntityId?: string | null; locationIds?: string[] },
    actor: DashboardAuthenticatedUser,
  ): Promise<RbacRow> {
    const name = input.name.trim();
    if (!name) throw badRequest('Role name is required');
    if (input.scopeType === 'ENTITY' && !input.legalEntityId) throw badRequest('An entity role must have a legal entity');
    if (input.scopeType === 'ENTITY' && (input.locationIds ?? []).length === 0) throw badRequest('An entity role must have at least one location');
    if (input.scopeType === 'PLATFORM' && input.legalEntityId) throw badRequest('A platform role cannot have a legal entity');
    const locationIds = await this.validateLocationIds(input.locationIds ?? [], input.legalEntityId ?? null);
    const duplicate = await this.dataSource.query(
      `SELECT "id" FROM "dash_core"."roles"
       WHERE lower("name") = lower($1)
         AND COALESCE("legal_entity_id", '00000000-0000-0000-0000-000000000000'::uuid)
             = COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)`,
      [name, input.legalEntityId ?? null],
    );
    if (duplicate[0]) throw new RpcException({ status: 409, code: 'ROLE_NAME_CONFLICT', message: 'A role with this name already exists' });
    const rows = await this.dataSource.query(
      `INSERT INTO "dash_core"."roles"
        ("name", "description", "scope_type", "legal_entity_id", "location_ids", "created_by", "updated_by")
       VALUES ($1, $2, $3, $4, $5::uuid[], $6, $6)
       RETURNING "id", "name", "description", "scope_type" AS "scopeType",
                 "legal_entity_id" AS "legalEntityId", "is_system_role" AS "isSystemRole",
                 "location_ids" AS "locationIds", cardinality("location_ids") AS "locationCount",
                 "is_active" AS "isActive"`,
      [name, input.description?.trim() || null, input.scopeType, input.legalEntityId ?? null, locationIds, actor.oid],
    );
    await this.writeAudit(actor, 'CREATE', 'ROLE', String(rows[0].id), null, rows[0]);
    return rows[0];
  }

  async updateRole(
    roleId: number,
    input: { name: string; description?: string | null; scopeType: 'PLATFORM' | 'ENTITY'; legalEntityId?: string | null; locationIds?: string[] },
    actor: DashboardAuthenticatedUser,
  ): Promise<RbacRow> {
    const existing = await this.dataSource.query('SELECT * FROM "dash_core"."roles" WHERE "id" = $1 AND "is_active" = true', [roleId]);
    if (!existing[0]) throw notFound(`Role #${roleId} not found`);
    if (existing[0].is_system_role) throw badRequest('System roles are read-only');
    if (input.scopeType === 'ENTITY' && !input.legalEntityId) throw badRequest('An entity role must have a legal entity');
    if (input.scopeType === 'ENTITY' && (input.locationIds ?? []).length === 0) throw badRequest('An entity role must have at least one location');
    if (input.scopeType === 'PLATFORM' && input.legalEntityId) throw badRequest('A platform role cannot have a legal entity');
    const locationIds = await this.validateLocationIds(input.locationIds ?? [], input.legalEntityId ?? null);
    const duplicate = await this.dataSource.query(
      `SELECT "id" FROM "dash_core"."roles"
       WHERE lower("name") = lower($1) AND "id" <> $3
         AND COALESCE("legal_entity_id", '00000000-0000-0000-0000-000000000000'::uuid)
             = COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)`,
      [input.name.trim(), input.legalEntityId ?? null, roleId],
    );
    if (duplicate[0]) throw new RpcException({ status: 409, code: 'ROLE_NAME_CONFLICT', message: 'A role with this name already exists' });
    const rows = await this.dataSource.query(
      `UPDATE "dash_core"."roles"
       SET "name" = $1, "description" = $2, "scope_type" = $3,
           "legal_entity_id" = $4, "location_ids" = $5::uuid[], "updated_by" = $6, "updated_at" = now()
       WHERE "id" = $7
       RETURNING "id", "name", "description", "scope_type" AS "scopeType",
                 "legal_entity_id" AS "legalEntityId", "is_system_role" AS "isSystemRole",
                 "location_ids" AS "locationIds", cardinality("location_ids") AS "locationCount",
                 "is_active" AS "isActive"`,
      [input.name.trim(), input.description?.trim() || null, input.scopeType, input.legalEntityId ?? null, locationIds, actor.oid, roleId],
    );
    await this.writeAudit(actor, 'UPDATE', 'ROLE', String(roleId), existing[0], rows[0]);
    return rows[0];
  }

  async listFeatures(): Promise<RbacRow[]> {
    return this.dataSource.query(`
      SELECT f."id", f."parent_id" AS "parentId", f."code", f."name", f."route",
             f."icon", f."display_order" AS "displayOrder",
             f."is_system_level" AS "isSystemLevel", f."is_active" AS "isActive"
      FROM "dash_core"."features" f
      WHERE f."is_active" = true
      ORDER BY f."display_order", f."name", f."id"
    `);
  }

  async createFeature(input: { parentId?: number | null; code: string; name: string; route?: string | null }, actor: DashboardAuthenticatedUser): Promise<RbacRow> {
    const code = input.code.trim();
    const name = input.name.trim();
    if (!code || !name) throw badRequest('Feature code and name are required');
    await this.assertFeatureParent(input.parentId);
    const duplicate = await this.dataSource.query('SELECT "id" FROM "dash_core"."features" WHERE lower("code") = lower($1)', [code]);
    if (duplicate[0]) throw new RpcException({ status: 409, code: 'FEATURE_CODE_CONFLICT', message: 'A feature with this code already exists' });
    const rows = await this.dataSource.query(
      `INSERT INTO "dash_core"."features" ("parent_id", "code", "name", "route")
       VALUES ($1, $2, $3, $4)
       RETURNING "id", "parent_id" AS "parentId", "code", "name", "route",
                 "is_system_level" AS "isSystemLevel", "is_active" AS "isActive"`,
      [input.parentId ?? null, code, name, input.route?.trim() || null],
    );
    await this.writeAudit(actor, 'CREATE', 'FEATURE', String(rows[0].id), null, rows[0]);
    return rows[0];
  }

  async updateFeature(featureId: number, input: { parentId?: number | null; code: string; name: string; route?: string | null }, actor: DashboardAuthenticatedUser): Promise<RbacRow> {
    const existing = await this.dataSource.query('SELECT * FROM "dash_core"."features" WHERE "id" = $1', [featureId]);
    if (!existing[0]) throw notFound(`Feature #${featureId} not found`);
    if (existing[0].is_system_level) throw badRequest('System features are read-only');
    if (input.parentId === featureId) throw badRequest('A feature cannot be its own parent');
    await this.assertFeatureParent(input.parentId);
    const duplicate = await this.dataSource.query('SELECT "id" FROM "dash_core"."features" WHERE lower("code") = lower($1) AND "id" <> $2', [input.code.trim(), featureId]);
    if (duplicate[0]) throw new RpcException({ status: 409, code: 'FEATURE_CODE_CONFLICT', message: 'A feature with this code already exists' });
    const rows = await this.dataSource.query(
      `UPDATE "dash_core"."features"
       SET "parent_id" = $1, "code" = $2, "name" = $3, "route" = $4
       WHERE "id" = $5
       RETURNING "id", "parent_id" AS "parentId", "code", "name", "route",
                 "is_system_level" AS "isSystemLevel", "is_active" AS "isActive"`,
      [input.parentId ?? null, input.code.trim(), input.name.trim(), input.route?.trim() || null, featureId],
    );
    await this.writeAudit(actor, 'UPDATE', 'FEATURE', String(featureId), existing[0], rows[0]);
    return rows[0];
  }

  private async assertFeatureParent(parentId?: number | null): Promise<void> {
    if (parentId === null || parentId === undefined) return;
    const parent = await this.dataSource.query('SELECT "id" FROM "dash_core"."features" WHERE "id" = $1 AND "is_active" = true', [parentId]);
    if (!parent[0]) throw badRequest('Parent feature is invalid or inactive');
  }

  private async writeAudit(actor: DashboardAuthenticatedUser, action: string, resourceType: string, resourceId: string, before: RbacRow | null, after: RbacRow | null): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO "dash_core"."audit_logs" ("actor_id", "action", "resource_type", "resource_id", "before", "after")
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
      [actor.oid, action, resourceType, resourceId, JSON.stringify(before), JSON.stringify(after)],
    );
  }

  async getRolePermissions(roleId: number, actorId?: string): Promise<RbacRow> {
    if (actorId) await this.assertRoleAccess(roleId, actorId);
    const role = await this.dataSource.query('SELECT "id" FROM "dash_core"."roles" WHERE "id" = $1 AND "is_active" = true', [roleId]);
    if (!role[0]) throw notFound(`Role #${roleId} not found`);
    const rows = await this.dataSource.query(
      `
      SELECT r."id" AS "roleId", r."name" AS "roleName",
             f."code" AS "featureKey", f."name" AS "featureName",
             COALESCE(rpc."can_view", false) AS "canView",
             COALESCE(rpc."can_create", false) AS "canCreate",
             COALESCE(rpc."can_edit", false) AS "canEdit",
             COALESCE(rpc."can_delete", false) AS "canDelete"
      FROM "dash_core"."roles" r
      CROSS JOIN "dash_core"."features" f
      LEFT JOIN "dash_core"."role_permission_configs" rpc
        ON rpc."role_id" = r."id" AND rpc."feature_key" = f."code"
      WHERE r."id" = $1 AND f."is_active" = true
      ORDER BY f."display_order", f."name", f."id"
    `,
      [roleId],
    );
    return {
      roleId,
      roleName: rows[0]?.roleName ?? '',
      permissions: rows.map((row: RbacRow) => ({
        featureKey: row.featureKey,
        featureName: row.featureName,
        canView: row.canView,
        canCreate: row.canCreate,
        canEdit: row.canEdit,
        canDelete: row.canDelete,
      })),
    };
  }

  async getUserPermissions(userId: string): Promise<RbacRow[]> {
    return this.dataSource.query(
      `
      SELECT f."code" AS "featureKey", f."name" AS "featureName",
             f."route" AS "featureRoute",
             (lower(regexp_replace(COALESCE(r."name", ''), '[\\s_-]+', '', 'g')) = 'saasadmin'
               OR COALESCE(rpc."can_view", false)) AS "canView",
             (lower(regexp_replace(COALESCE(r."name", ''), '[\\s_-]+', '', 'g')) = 'saasadmin'
               OR COALESCE(rpc."can_create", false)) AS "canCreate",
             (lower(regexp_replace(COALESCE(r."name", ''), '[\\s_-]+', '', 'g')) = 'saasadmin'
               OR COALESCE(rpc."can_edit", false)) AS "canEdit",
             (lower(regexp_replace(COALESCE(r."name", ''), '[\\s_-]+', '', 'g')) = 'saasadmin'
               OR COALESCE(rpc."can_delete", false)) AS "canDelete"
      FROM "dash_core"."features" f
      LEFT JOIN "dash_auth"."users" u ON (u."id"::text = $1 OR u."cognito_sub" = $1) AND u."is_active" = true
      LEFT JOIN "dash_core"."roles" r ON r."id" = u."role_id" AND r."is_active" = true
      LEFT JOIN "dash_core"."role_permission_configs" rpc
        ON rpc."role_id" = r."id" AND rpc."feature_key" = f."code"
      WHERE f."is_active" = true
      ORDER BY f."display_order", f."name", f."id"
    `,
      [userId],
    );
  }

  /** Checks the user's role against one feature (Franchise Setup unless another feature key is given). */
  async requireUserPermission(userId: string, action: 'canView' | 'canCreate' | 'canEdit' | 'canDelete', featureKey = 'franchise-setup'): Promise<void> {
    const column = { canView: 'can_view', canCreate: 'can_create', canEdit: 'can_edit', canDelete: 'can_delete' }[action];
    const rows: Array<{ allowed: boolean }> = await this.dataSource.query(
      `
      SELECT COALESCE(bool_or(
        lower(regexp_replace(r."name", '[\\s_-]+', '', 'g')) = 'saasadmin'
        OR (COALESCE(rpc."can_view", false) AND COALESCE(rpc."${column}", false))
      ), false) AS "allowed"
      FROM "dash_auth"."users" u
      JOIN "dash_core"."roles" r ON r."id" = u."role_id" AND r."is_active" = true
      JOIN "dash_core"."features" f ON f."is_active" = true AND f."code" = $2
      LEFT JOIN "dash_core"."role_permission_configs" rpc
        ON rpc."role_id" = r."id" AND rpc."feature_key" = f."code"
      WHERE (u."id"::text = $1 OR u."cognito_sub" = $1) AND u."is_active" = true
    `,
      [userId, featureKey],
    );
    if (!rows[0]?.allowed) {
      throw new RpcException({ status: 403, code: 'FORBIDDEN', message: 'You do not have permission to perform this location action.' });
    }
  }

  async updateRolePermissions(
    roleId: number,
    permissions: Array<{ featureKey: string; canView: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean }>,
    actor: DashboardAuthenticatedUser,
    ip?: string,
  ): Promise<RbacRow> {
    await this.assertRoleAccess(roleId, actor.oid);
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const role = await runner.query('SELECT * FROM "dash_core"."roles" WHERE "id" = $1 AND "is_active" = true FOR UPDATE', [roleId]);
      if (!role[0]) throw notFound(`Role #${roleId} not found`);
      const features = await runner.query('SELECT "code", "name" FROM "dash_core"."features" WHERE "is_active" = true');
      const featureKeys = new Set(features.map((feature: RbacRow) => feature.code));
      const unique = new Map(permissions.map((permission) => [permission.featureKey, permission]));
      if (unique.size !== permissions.length || [...unique.keys()].some((key) => !featureKeys.has(key))) {
        throw badRequest('One or more feature keys are invalid or duplicated');
      }
      const beforeRows = await runner.query(
        'SELECT "feature_key" AS "featureKey", "can_view" AS "canView", "can_create" AS "canCreate", "can_edit" AS "canEdit", "can_delete" AS "canDelete" FROM "dash_core"."role_permission_configs" WHERE "role_id" = $1',
        [roleId],
      );
      const before = beforeRows;
      const after = features.map((feature: RbacRow) => {
        const value = unique.get(feature.code as string);
        return {
          featureKey: feature.code,
          featureName: feature.name,
          canView: value?.canView ?? false,
          canCreate: value?.canCreate ?? false,
          canEdit: value?.canEdit ?? false,
          canDelete: value?.canDelete ?? false,
        };
      });
      for (const permission of after) {
        await runner.query(
          `INSERT INTO "dash_core"."role_permission_configs"
            ("role_id", "feature_key", "can_view", "can_create", "can_edit", "can_delete", "updated_at")
           VALUES ($1, $2, $3, $4, $5, $6, now())
           ON CONFLICT ("role_id", "feature_key") DO UPDATE SET
             "can_view" = EXCLUDED."can_view",
             "can_create" = EXCLUDED."can_create",
             "can_edit" = EXCLUDED."can_edit",
             "can_delete" = EXCLUDED."can_delete",
             "updated_at" = now()`,
          [roleId, permission.featureKey, permission.canView, permission.canCreate, permission.canEdit, permission.canDelete],
        );
      }
      await runner.query(
        `DELETE FROM "dash_core"."role_permission_configs"
         WHERE "role_id" = $1
           AND "feature_key" <> ALL($2::varchar[])`,
        [roleId, after.map((permission: RbacRow) => permission.featureKey)],
      );
      await runner.query(
        `INSERT INTO "dash_core"."audit_logs" ("actor_id", "action", "resource_type", "resource_id", "before", "after", "ip")
         VALUES ($1, 'UPDATE_PERMISSIONS', 'ROLE', $2, $3::jsonb, $4::jsonb, $5)`,
        [actor.oid, String(roleId), JSON.stringify({ permissions: before }), JSON.stringify({ permissions: after }), ip ?? null],
      );
      await runner.commitTransaction();
      return this.getRolePermissions(roleId);
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }

  private async validateLocationIds(locationIds: string[], legalEntityId: string | null): Promise<string[]> {
    const uniqueIds = [...new Set(locationIds)];
    if (uniqueIds.length === 0) return [];
    const validLocations: Array<{ id: string }> = await this.dataSource.query(
      `SELECT l."id"
       FROM "dash_core"."locations" l
       WHERE l."id" = ANY($1::uuid[])
         AND l."is_active" = true
         AND ($2::uuid IS NULL OR l."legal_entity_id" = $2::uuid)`,
      [uniqueIds, legalEntityId],
    );
    if (validLocations.length !== uniqueIds.length) throw badRequest('One or more locations are invalid for this role');
    return uniqueIds.sort();
  }

  async listAuditLogs(
    query: { action?: string; resourceType?: string; resourceId?: string; page: number; limit: number },
    actorId?: string,
  ): Promise<{ items: RbacRow[]; page: number; limit: number; total: number }> {
    const conditions: string[] = [];
    const values: unknown[] = [];
    for (const [column, value] of [
      ['action', query.action],
      ['resource_type', query.resourceType],
      ['resource_id', query.resourceId],
    ] as const) {
      if (value) {
        values.push(value);
        conditions.push(`a."${column}" = $${values.length}`);
      }
    }
    if (actorId) {
      const scope = await this.getActorScope(actorId);
      if (scope?.legalEntityId) {
        values.push(scope.legalEntityId);
        values.push(scope.locationIds);
        conditions.push(`(
            a."resource_type" <> 'ROLE'
            OR EXISTS (
              SELECT 1 FROM "dash_core"."roles" scoped_role
              WHERE scoped_role."id"::text = a."resource_id"
                AND (
                  scoped_role."scope_type" = 'PLATFORM'
                  OR (
                    scoped_role."legal_entity_id" = $${values.length - 1}
                    AND scoped_role."location_ids" && $${values.length}::uuid[]
                  )
                )
            )
          )`);
      }
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRows: Array<{ count: string }> = await this.dataSource.query(`SELECT count(*)::text AS "count" FROM "dash_core"."audit_logs" a ${where}`, values);
    const limit = Math.min(query.limit, 100);
    const offset = (query.page - 1) * limit;
    const rows = await this.dataSource.query(
      `SELECT a."id"::text AS "id", a."actor_id" AS "actorId", a."action",
              u."email" AS "actorEmail",
              a."resource_type" AS "resourceType", a."resource_id" AS "resourceId",
              a."before", a."after", a."ip", a."created_at" AS "createdAt"
       FROM "dash_core"."audit_logs" a
       LEFT JOIN "dash_auth"."users" u ON u."id" = a."actor_id"
       ${where}
       ORDER BY a."created_at" DESC, a."id" DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    );
    return { items: rows, page: query.page, limit, total: Number(countRows[0]?.count ?? 0) };
  }

  private async getActorScope(actorId: string): Promise<{ legalEntityId: string | null; locationIds: string[]; isPlatform: boolean }> {
    const rows = await this.dataSource.query(
      `SELECT r."scope_type" AS "scopeType", r."legal_entity_id" AS "legalEntityId",
              r."location_ids" AS "locationIds",
              lower(regexp_replace(r."name", '[\\s_-]+', '', 'g')) AS "roleName"
       FROM "dash_auth"."users" u
       JOIN "dash_core"."roles" r ON r."id" = u."role_id"
       WHERE u."id" = $1 AND u."is_active" = true AND r."is_active" = true`,
      [actorId],
    );
    const row = rows[0];
    if (!row) return { legalEntityId: null, locationIds: [], isPlatform: false };
    const isSaasAdmin = row.roleName === 'saasadmin';
    return {
      legalEntityId: isSaasAdmin || row.scopeType === 'PLATFORM' ? null : row.legalEntityId,
      locationIds: isSaasAdmin || row.scopeType === 'PLATFORM' ? [] : row.locationIds ?? [],
      isPlatform: isSaasAdmin || row.scopeType === 'PLATFORM',
    };
  }

  private async assertRoleAccess(roleId: number, actorId: string): Promise<void> {
    const scope = await this.getActorScope(actorId);
    if (scope.isPlatform || !scope.legalEntityId) return;
    const rows = await this.dataSource.query(
      `SELECT 1 FROM "dash_core"."roles"
       WHERE "id" = $1 AND "is_active" = true
         AND ("scope_type" = 'PLATFORM' OR (
           "legal_entity_id" = $2 AND "location_ids" && $3::uuid[]
         ))`,
      [roleId, scope.legalEntityId, scope.locationIds],
    );
    if (!rows[0]) throw notFound(`Role #${roleId} not found`);
  }
}

function notFound(message: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message });
}

function badRequest(message: string): RpcException {
  return new RpcException({ status: 400, code: 'VALIDATION_ERROR', message });
}

import { EntitySchema } from 'typeorm';

export type RbacRole = {
  id: number;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  scopeType: 'PLATFORM' | 'ENTITY';
  organizationId: string | null;
  legalEntityId: string | null;
  locationIds: string[];
  isTemplate: boolean;
  isActive: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type Feature = {
  id: number;
  parentId: number | null;
  code: string;
  name: string;
  route: string | null;
  icon: string | null;
  displayOrder: number;
  isSystemLevel: boolean;
  isActive: boolean;
};

export type UserRoleAssignment = {
  id: number;
  userId: string;
  roleId: number;
  createdAt: Date;
};

export type AuditLog = {
  id: number;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  createdAt: Date;
};

export type UserLocation = { userId: string; locationId: string };

export const RbacRoleEntity = new EntitySchema<RbacRole>({
  name: 'RbacRole',
  schema: 'dash_core',
  tableName: 'roles',
  columns: {
    id: { type: 'int', primary: true, generated: 'increment' },
    name: { type: 'varchar', length: 64 },
    description: { type: 'varchar', length: 500, nullable: true },
    isSystemRole: { name: 'is_system_role', type: 'boolean', default: false },
    scopeType: { name: 'scope_type', type: 'varchar', length: 16 },
    organizationId: { name: 'organization_id', type: 'uuid', nullable: true },
    legalEntityId: { name: 'legal_entity_id', type: 'uuid', nullable: true },
    locationIds: { name: 'location_ids', type: 'uuid', array: true, default: '{}' },
    isTemplate: { name: 'is_template', type: 'boolean', default: false },
    isActive: { name: 'is_active', type: 'boolean', default: true },
    createdBy: { name: 'created_by', type: 'uuid', nullable: true },
    updatedBy: { name: 'updated_by', type: 'uuid', nullable: true },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
    updatedAt: { name: 'updated_at', type: 'timestamptz', updateDate: true },
  },
});

export const FeatureEntity = new EntitySchema<Feature>({
  name: 'Feature',
  schema: 'dash_core',
  tableName: 'features',
  columns: {
    id: { type: 'int', primary: true, generated: 'increment' },
    parentId: { name: 'parent_id', type: 'int', nullable: true },
    code: { type: 'varchar', length: 120 },
    name: { type: 'varchar', length: 150 },
    route: { type: 'varchar', length: 255, nullable: true },
    icon: { type: 'varchar', length: 100, nullable: true },
    displayOrder: { name: 'display_order', type: 'int', default: 0 },
    isSystemLevel: { name: 'is_system_level', type: 'boolean', default: false },
    isActive: { name: 'is_active', type: 'boolean', default: true },
  },
});

export const UserRoleAssignmentEntity = new EntitySchema<UserRoleAssignment>({
  name: 'UserRoleAssignment',
  schema: 'dash_core',
  tableName: 'user_roles',
  columns: {
    id: { type: 'int', primary: true, generated: 'increment' },
    userId: { name: 'user_id', type: 'uuid' },
    roleId: { name: 'role_id', type: 'int' },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
  },
});

export const AuditLogEntity = new EntitySchema<AuditLog>({
  name: 'AuditLog',
  schema: 'dash_core',
  tableName: 'audit_logs',
  columns: {
    id: { type: 'int', primary: true, generated: 'increment' },
    actorId: { name: 'actor_id', type: 'uuid', nullable: true },
    action: { type: 'varchar', length: 100 },
    resourceType: { name: 'resource_type', type: 'varchar', length: 100 },
    resourceId: { name: 'resource_id', type: 'varchar', length: 150, nullable: true },
    before: { name: 'before', type: 'jsonb', nullable: true },
    after: { name: 'after', type: 'jsonb', nullable: true },
    ip: { type: 'inet', nullable: true },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
  },
});

export const UserLocationEntity = new EntitySchema<UserLocation>({
  name: 'UserLocation',
  schema: 'dash_core',
  tableName: 'user_locations',
  columns: {
    userId: { name: 'user_id', type: 'uuid', primary: true },
    locationId: { name: 'location_id', type: 'uuid', primary: true },
  },
});

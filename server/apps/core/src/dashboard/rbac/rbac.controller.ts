import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import {
  DASHBOARD_CORE_PATTERNS,
  hasRole,
  type AuditLogQueryDto,
  type CreateFeatureDto,
  type CreateRoleDto,
  type DashboardAuthenticatedUser,
  type UpdateFeatureDto,
  type UpdateRoleDto,
  type UpdateRolePermissionsDto,
} from '@app/common';
import { RbacService } from './rbac.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

function requireRbacAdmin(user: DashboardAuthenticatedUser): DashboardAuthenticatedUser {
  if (!hasRole(user.roles, 'SaaSAdmin') && !hasRole(user.roles, 'SuperAdmin') && !hasRole(user.roles, 'Admin')) {
    throw new RpcException({ status: 403, code: 'FORBIDDEN', message: 'Only an administrator can access RBAC management' });
  }
  return user;
}

@Controller()
export class RbacController {
  constructor(private readonly service: RbacService) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_ROLES_LIST)
  roles(@Payload() { user }: WithUser) {
    requireRbacAdmin(user);
    return this.service.listRoles(user.oid);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_ROLES_CREATE)
  createRole(@Payload() { dto, user }: WithUser<{ dto: CreateRoleDto }>) {
    return this.service.createRole(dto, requireRbacAdmin(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_ROLES_UPDATE)
  updateRole(@Payload() { id, dto, user }: WithUser<{ id: number; dto: UpdateRoleDto }>) {
    return this.service.updateRole(id, dto, requireRbacAdmin(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_FEATURES_LIST)
  features(@Payload() { user }: WithUser) {
    requireRbacAdmin(user);
    return this.service.listFeatures();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_FEATURES_CREATE)
  createFeature(@Payload() { dto, user }: WithUser<{ dto: CreateFeatureDto }>) {
    return this.service.createFeature(dto, requireRbacAdmin(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_FEATURES_UPDATE)
  updateFeature(@Payload() { id, dto, user }: WithUser<{ id: number; dto: UpdateFeatureDto }>) {
    return this.service.updateFeature(id, dto, requireRbacAdmin(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_ROLE_PERMISSIONS_GET)
  rolePermissions(@Payload() { id, user }: WithUser<{ id: number }>) {
    requireRbacAdmin(user);
    return this.service.getRolePermissions(id, user.oid);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_ROLE_PERMISSIONS_UPDATE)
  updateRolePermissions(@Payload() { id, dto, user, ip }: WithUser<{ id: number; dto: UpdateRolePermissionsDto; ip?: string }>) {
    requireRbacAdmin(user);
    return this.service.updateRolePermissions(id, dto.permissions, user, ip);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_MY_PERMISSIONS)
  myPermissions(@Payload() { user }: WithUser) {
    return this.service.getUserPermissions(user.oid);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.RBAC_AUDIT_LOGS_LIST)
  auditLogs(@Payload() { query, user }: WithUser<{ query: AuditLogQueryDto }>) {
    requireRbacAdmin(user);
    return this.service.listAuditLogs(query, user.oid);
  }
}

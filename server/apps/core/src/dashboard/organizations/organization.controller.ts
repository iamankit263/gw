import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import {
  DASHBOARD_CORE_PATTERNS,
  hasRole,
  type CreateOrganizationDto,
  type DashboardAuthenticatedUser,
  type UpdateOrganizationDto,
} from '@app/common';
import { OrganizationService } from './organization.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

function requireSaasAdmin(user: DashboardAuthenticatedUser): void {
  if (!hasRole(user.roles, 'SaaSAdmin')) {
    throw new RpcException({ status: 403, code: 'FORBIDDEN', message: 'Only a SaaS Admin can manage organizations' });
  }
}

@Controller()
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_LIST)
  list(@Payload() { user }: WithUser) {
    return this.organizationService.listForUser(user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_GET)
  get(@Payload() { id, user }: WithUser<{ id: string }>) {
    return this.organizationService.getForUser(id, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_CREATE)
  create(@Payload() { dto, user }: WithUser<{ dto: CreateOrganizationDto }>) {
    requireSaasAdmin(user);
    return this.organizationService.create(dto);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_UPDATE)
  update(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateOrganizationDto }>) {
    requireSaasAdmin(user);
    return this.organizationService.update(id, dto);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_DELETE)
  async delete(@Payload() { id, user }: WithUser<{ id: string }>) {
    requireSaasAdmin(user);
    await this.organizationService.delete(id);
    return { deleted: true };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ORGANIZATION_ACCESS_CHECK)
  checkAccess(@Payload() { userId, organizationId, user }: WithUser<{ userId: string; organizationId: string }>) {
    return this.organizationService.checkAccess(userId, organizationId, user);
  }
}

import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { CreateOwnerGroupDto, DASHBOARD_CORE_PATTERNS, type DashboardAuthenticatedUser, type UpdateOwnerGroupDto } from '@app/common';
import { OwnerGroupService } from './owner-group.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

function requireOrganization(user: DashboardAuthenticatedUser): string {
  if (!user.organizationId) throw new Error('DashboardAuthGuard must attach an organizationId for this route');
  return user.organizationId;
}

@Controller()
export class OwnerGroupController {
  constructor(private readonly ownerGroupService: OwnerGroupService) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_LIST)
  list(@Payload() { user }: WithUser) {
    return this.ownerGroupService.list(user.organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_GET)
  get(@Payload() { id, user }: WithUser<{ id: string }>) {
    return this.ownerGroupService.get(id, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_CREATE)
  create(@Payload() { dto, user }: WithUser<{ dto: CreateOwnerGroupDto }>) {
    return this.ownerGroupService.create(dto, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_UPDATE)
  update(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateOwnerGroupDto }>) {
    return this.ownerGroupService.update(id, dto, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_DELETE)
  async delete(@Payload() { id, user }: WithUser<{ id: string }>) {
    await this.ownerGroupService.delete(id, requireOrganization(user));
    return { deleted: true };
  }
}

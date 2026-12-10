import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { DASHBOARD_CORE_PATTERNS, type CreateLegalEntityDto, type DashboardAuthenticatedUser, type UpdateLegalEntityDto } from '@app/common';
import { LegalEntityService } from './legal-entity.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

function requireOrganization(user: DashboardAuthenticatedUser): string {
  if (!user.organizationId) {
    throw new Error('DashboardAuthGuard must attach an organizationId for this route');
  }
  return user.organizationId;
}

@Controller()
export class LegalEntityController {
  constructor(private readonly legalEntityService: LegalEntityService) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_LIST)
  list(@Payload() { user }: WithUser) {
    return this.legalEntityService.list(user.organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_GET)
  get(@Payload() { id, user }: WithUser<{ id: string }>) {
    return this.legalEntityService.get(id, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_CREATE)
  create(@Payload() { dto, user }: WithUser<{ dto: CreateLegalEntityDto }>) {
    return this.legalEntityService.create(dto, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_UPDATE)
  update(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateLegalEntityDto }>) {
    return this.legalEntityService.update(id, dto, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_DELETE)
  async delete(@Payload() { id, user }: WithUser<{ id: string }>) {
    await this.legalEntityService.delete(id, requireOrganization(user));
    return { deleted: true };
  }
}

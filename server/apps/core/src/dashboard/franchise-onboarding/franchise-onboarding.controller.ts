import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  DASHBOARD_CORE_PATTERNS,
  type CreateFranchiseOnboardingDraftDto,
  type DashboardAuthenticatedUser,
  type SaveOnboardingConfigurationDto,
  type UpdateFranchiseOnboardingAgreementDto,
} from '@app/common';
import { FranchiseOnboardingService } from './franchise-onboarding.service.js';
import { RbacService } from '../rbac/rbac.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

function requireOrganization(user: DashboardAuthenticatedUser): string {
  if (!user.organizationId) throw new Error('DashboardAuthGuard must attach an organizationId for this route');
  return user.organizationId;
}

function actorName(user: DashboardAuthenticatedUser): string {
  return (user.preferredUsername || user.name || user.oid || 'unknown').slice(0, 255);
}

@Controller()
export class FranchiseOnboardingController {
  constructor(
    private readonly service: FranchiseOnboardingService,
    private readonly rbac: RbacService,
  ) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_LIST)
  list(@Payload() { user }: WithUser) {
    return this.service.list(requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_CREATE)
  async create(@Payload() { dto, user }: WithUser<{ dto: CreateFranchiseOnboardingDraftDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    return this.service.create(dto.locationId, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_SAVE_AGREEMENT)
  async saveAgreement(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateFranchiseOnboardingAgreementDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    return this.service.saveAgreement(id, requireOrganization(user), dto);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_SAVE_CONFIGURATION)
  async saveConfiguration(@Payload() { id, dto, user }: WithUser<{ id: string; dto: SaveOnboardingConfigurationDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    return this.service.saveConfiguration(id, requireOrganization(user), { ratesSetupId: dto.ratesSetupId, guestServiceSetupId: dto.guestServiceSetupId });
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_COMPLETE)
  async complete(@Payload() { id, user }: WithUser<{ id: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    return this.service.complete(id, requireOrganization(user), actorName(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_DELETE)
  async delete(@Payload() { id, user }: WithUser<{ id: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    await this.service.delete(id, requireOrganization(user));
    return { deleted: true };
  }
}

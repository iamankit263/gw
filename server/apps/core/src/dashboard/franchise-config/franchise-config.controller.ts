import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  DASHBOARD_CORE_PATTERNS,
  type DashboardAuthenticatedUser,
  type GmfVersionDto,
  type GuestServiceSetupDto,
  type GuestServiceVersionDto,
  type RatesSetupDto,
  type RateVersionDto,
  type ReservationSourceDto,
  type TrustVersionDto,
  type UpdateCorpFranchiseDto,
} from '@app/common';
import { FranchiseConfigService } from './franchise-config.service.js';
import { RbacService } from '../rbac/rbac.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };
type Action = 'canView' | 'canEdit';

function requireOrganization(user: DashboardAuthenticatedUser): string {
  if (!user.organizationId) throw new Error('DashboardAuthGuard must attach an organizationId for this route');
  return user.organizationId;
}

function actorName(user: DashboardAuthenticatedUser): string {
  return (user.preferredUsername || user.name || user.oid || 'unknown').slice(0, 255);
}

/** Franchise Configuration: one config record per location with six effective-dated configs. */
@Controller()
export class FranchiseConfigController {
  constructor(
    private readonly service: FranchiseConfigService,
    private readonly rbac: RbacService,
  ) {}

  private async authorize(user: DashboardAuthenticatedUser, action: Action): Promise<{ organizationId: string; actor: string }> {
    await this.rbac.requireUserPermission(user.oid, action);
    return { organizationId: requireOrganization(user), actor: actorName(user) };
  }

  /** The master is shared by every franchise, so it has its own permission rather than Franchise Setup. */
  private async authorizeMaster(user: DashboardAuthenticatedUser, action: Action): Promise<void> {
    await this.rbac.requireUserPermission(user.oid, action, 'reservation-sources');
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RECORD_GET)
  async record(@Payload() { id, user }: WithUser<{ id: string }>) {
    const { organizationId } = await this.authorize(user, 'canView');
    return this.service.getRecord(id, organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RECORD_UPDATE)
  async updateRecord(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateCorpFranchiseDto }>) {
    const { organizationId } = await this.authorize(user, 'canEdit');
    return this.service.setCorpFranchise(id, organizationId, dto.corpFranchise);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_DEFAULTS)
  async gmfDefaults(@Payload() { id, user }: WithUser<{ id: string }>) {
    const { organizationId } = await this.authorize(user, 'canView');
    return this.service.gmfDefaults(id, organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_TRUST_SAVE)
  async saveTrust(@Payload() { id, configId, dto, user }: WithUser<{ id: string; configId: string | null; dto: TrustVersionDto }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.saveTrust(id, organizationId, configId, dto, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_TRUST_DELETE)
  async deleteTrust(@Payload() { id, configId, user }: WithUser<{ id: string; configId: string }>) {
    const { organizationId } = await this.authorize(user, 'canEdit');
    return this.service.deleteTrust(id, organizationId, configId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATE_SAVE)
  async saveRate(@Payload() { id, rateType, configId, dto, user }: WithUser<{ id: string; rateType: string; configId: string | null; dto: RateVersionDto }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.saveRate(id, organizationId, rateType, configId, dto, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATE_DELETE)
  async deleteRate(@Payload() { id, rateType, configId, user }: WithUser<{ id: string; rateType: string; configId: string }>) {
    const { organizationId } = await this.authorize(user, 'canEdit');
    return this.service.deleteRate(id, organizationId, rateType, configId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_SAVE)
  async saveGuestService(@Payload() { id, configId, dto, user }: WithUser<{ id: string; configId: string | null; dto: GuestServiceVersionDto }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.saveGuestService(id, organizationId, configId, dto, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_DELETE)
  async deleteGuestService(@Payload() { id, configId, user }: WithUser<{ id: string; configId: string }>) {
    const { organizationId } = await this.authorize(user, 'canEdit');
    return this.service.deleteGuestService(id, organizationId, configId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_SAVE)
  async saveGmf(@Payload() { id, configId, dto, user }: WithUser<{ id: string; configId: string | null; dto: GmfVersionDto }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.saveGmf(id, organizationId, configId, dto, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_DELETE)
  async deleteGmf(@Payload() { id, configId, user }: WithUser<{ id: string; configId: string }>) {
    const { organizationId } = await this.authorize(user, 'canEdit');
    return this.service.deleteGmf(id, organizationId, configId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCES)
  async reservationSources(@Payload() { user }: WithUser) {
    await this.authorize(user, 'canView');
    return this.service.reservationSources();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCE_MASTER)
  async reservationSourceMaster(@Payload() { user }: WithUser) {
    await this.authorizeMaster(user, 'canView');
    return this.service.listReservationSourceMaster();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCE_SAVE)
  async saveReservationSource(@Payload() { sourceId, dto, user }: WithUser<{ sourceId: string | null; dto: ReservationSourceDto }>) {
    await this.authorizeMaster(user, 'canEdit');
    return this.service.saveReservationSource(sourceId, dto);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_SETUPS_LIST)
  async setups(@Payload() { configType, user }: WithUser<{ configType?: 'rates' | 'guest_service_fee' }>) {
    const { organizationId } = await this.authorize(user, 'canView');
    return this.service.listSetups(organizationId, configType);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATES_SETUP_SAVE)
  async saveRatesSetup(@Payload() { setupId, dto, user }: WithUser<{ setupId: string | null; dto: RatesSetupDto }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.saveRatesSetup(organizationId, setupId, dto, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_SETUP_SAVE)
  async saveGuestServiceSetup(@Payload() { setupId, dto, user }: WithUser<{ setupId: string | null; dto: GuestServiceSetupDto }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.saveGuestServiceSetup(organizationId, setupId, dto, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.FRANCHISE_SETUP_SET_DEFAULT)
  async setDefaultSetup(@Payload() { setupId, user }: WithUser<{ setupId: string }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.setDefaultSetup(organizationId, setupId, actor);
  }
}

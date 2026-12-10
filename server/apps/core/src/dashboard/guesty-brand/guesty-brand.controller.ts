import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { DASHBOARD_CORE_PATTERNS, type AutoPopulateField, type DashboardAuthenticatedUser } from '@app/common';
import { GuestyBrandService, type Actor } from './guesty-brand.service.js';
import { RbacService } from '../rbac/rbac.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };
type Action = 'canView' | 'canEdit';

function actorFor(user: DashboardAuthenticatedUser): Actor {
  return { id: user.oid, name: (user.preferredUsername || user.name || user.oid || 'unknown').slice(0, 255) };
}

@Controller()
export class GuestyBrandController {
  constructor(
    private readonly service: GuestyBrandService,
    private readonly rbac: RbacService,
  ) {}

  private async authorize(user: DashboardAuthenticatedUser, action: Action): Promise<{ organizationId: string; actor: Actor }> {
    await this.rbac.requireUserPermission(user.oid, action);
    if (!user.organizationId) throw new Error('DashboardAuthGuard must attach an organizationId for this route');
    return { organizationId: user.organizationId, actor: actorFor(user) };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_OVERVIEW)
  async overview(@Payload() { user }: WithUser) {
    const { organizationId } = await this.authorize(user, 'canView');
    return this.service.overview(organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_MAP)
  async map(@Payload() { brandId, locationId, user }: WithUser<{ brandId: string; locationId: string }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.map(brandId, locationId, organizationId, actor);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_MOVE)
  async move(@Payload() { brandId, locationId, user }: WithUser<{ brandId: string; locationId: string }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    await this.service.move(brandId, locationId, organizationId, actor);
    return { moved: true };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_UNMAP)
  async unmap(@Payload() { brandId, user }: WithUser<{ brandId: string }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    await this.service.unmap(brandId, organizationId, actor);
    return { unmapped: true };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_SET_DEFAULT)
  async setDefault(@Payload() { brandId, user }: WithUser<{ brandId: string }>) {
    const { actor } = await this.authorize(user, 'canEdit');
    await this.service.setDefault(brandId, actor);
    return { default: true };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_LOCATION_STATE)
  async locationState(@Payload() { locationId, user }: WithUser<{ locationId: string }>) {
    const { organizationId } = await this.authorize(user, 'canView');
    return this.service.locationState(locationId, organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_PROPOSAL)
  async proposal(@Payload() { locationId, brandId, user }: WithUser<{ locationId: string; brandId?: string }>) {
    const { organizationId } = await this.authorize(user, 'canView');
    return this.service.proposal(locationId, brandId, organizationId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.GUESTY_APPLY_AUTOPOPULATE)
  async applyAutoPopulate(@Payload() { locationId, brandId, fields, user }: WithUser<{ locationId: string; brandId: string; fields: AutoPopulateField[] }>) {
    const { organizationId, actor } = await this.authorize(user, 'canEdit');
    return this.service.applyAutoPopulate(locationId, brandId, fields, organizationId, actor);
  }
}

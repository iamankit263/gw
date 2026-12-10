import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { DASHBOARD_CORE_PATTERNS, type CreateLocationDto, type DashboardAuthenticatedUser, type UpdateLocationDto } from '@app/common';
import { LocationService } from './location.service.js';
import { LocationProfileService } from './location-profile.service.js';
import { RbacService } from '../rbac/rbac.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

function requireOrganization(user: DashboardAuthenticatedUser): string {
  if (!user.organizationId) throw new Error('DashboardAuthGuard must attach an organizationId for this route');
  return user.organizationId;
}

/** Guesty auto-populate-field tracking from the original is deferred until the guesty-brand domain is ported. */
@Controller()
export class LocationController {
  constructor(
    private readonly locationService: LocationService,
    private readonly profileService: LocationProfileService,
    private readonly rbac: RbacService,
  ) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATIONS_LIST)
  async list(@Payload() { legalEntityId, user }: WithUser<{ legalEntityId?: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canView');
    return this.locationService.list(legalEntityId, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATIONS_GET)
  async get(@Payload() { id, user }: WithUser<{ id: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canView');
    return this.locationService.get(id, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATIONS_CREATE)
  async create(@Payload() { dto, user }: WithUser<{ dto: CreateLocationDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canCreate');
    return this.locationService.create(dto, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATIONS_UPDATE)
  async update(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateLocationDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    return this.locationService.update(id, dto, requireOrganization(user));
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATIONS_DELETE)
  async delete(@Payload() { id, user }: WithUser<{ id: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canDelete');
    await this.locationService.delete(id, requireOrganization(user));
    return { deleted: true };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATION_PROFILE_GET)
  async profileGet(@Payload() { id, section, user }: WithUser<{ id: string; section: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canView');
    return this.profileService.get(id, requireOrganization(user), section);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.LOCATION_PROFILE_SAVE)
  async profileSave(@Payload() { id, section, notes, user }: WithUser<{ id: string; section: string; notes: string }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit');
    return this.profileService.save(id, requireOrganization(user), section, notes);
  }
}

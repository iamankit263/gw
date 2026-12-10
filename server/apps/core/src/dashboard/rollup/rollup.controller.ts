import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  DASHBOARD_CORE_PATTERNS,
  type CreateRollupSourceDto,
  type CreateSourceMappingDto,
  type CreateSourceTypeDto,
  type DashboardAuthenticatedUser,
  type RollupPaginationQueryDto,
  type UpdateRollupSourceDto,
  type UpdateSourceMappingDto,
  type UpdateSourceTypeDto,
} from '@app/common';
import { RollupService } from './rollup.service.js';
import { RbacService } from '../rbac/rbac.service.js';

type WithUser<T = Record<string, never>> = T & { user: DashboardAuthenticatedUser };

@Controller()
export class RollupController {
  constructor(
    private readonly service: RollupService,
    private readonly rbac: RbacService,
  ) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_LIST)
  async listSourceTypes(@Payload() { query, user }: WithUser<{ query: RollupPaginationQueryDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canView', 'ROLLUP_SOURCE_TYPE_VIEW');
    return this.service.listSourceTypes(query);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_ACTIVE)
  listActiveSourceTypes() {
    return this.service.listActiveSourceTypes();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_CREATE)
  async createSourceType(@Payload() { dto, user }: WithUser<{ dto: CreateSourceTypeDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canCreate', 'ROLLUP_SOURCE_TYPE_CREATE');
    return this.service.createSourceType(dto, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_UPDATE)
  async updateSourceType(@Payload() { id, dto, user }: WithUser<{ id: number; dto: UpdateSourceTypeDto }>) {
    await this.rbac.requireUserPermission(user.oid, 'canEdit', 'ROLLUP_SOURCE_TYPE_EDIT');
    return this.service.updateSourceType(id, dto, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_TOGGLE)
  async toggleSourceType(@Payload() { id, isActive, user }: WithUser<{ id: number; isActive: boolean }>) {
    await this.rbac.requireUserPermission(user.oid, 'canDelete', 'ROLLUP_SOURCE_TYPE_TOGGLE');
    return this.service.toggleSourceType(id, isActive, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCES_LIST)
  listSources(@Payload() { query }: WithUser<{ query: RollupPaginationQueryDto }>) {
    return this.service.listSources(query);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCES_CREATE)
  createSource(@Payload() { dto, user }: WithUser<{ dto: CreateRollupSourceDto }>) {
    return this.service.createSource(dto, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCES_UPDATE)
  updateSource(@Payload() { id, dto, user }: WithUser<{ id: string; dto: UpdateRollupSourceDto }>) {
    return this.service.updateSource(id, dto, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_MAPPINGS_LIST)
  listMappings(@Payload() { query }: WithUser<{ query: RollupPaginationQueryDto }>) {
    return this.service.listMappings(query);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_MAPPINGS_CREATE)
  createMapping(@Payload() { dto, user }: WithUser<{ dto: CreateSourceMappingDto }>) {
    return this.service.createMapping(dto, user);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.ROLLUP_MAPPINGS_UPDATE)
  updateMapping(@Payload() { guestySource, dto, user }: WithUser<{ guestySource: string; dto: UpdateSourceMappingDto }>) {
    return this.service.updateMapping(guestySource, dto, user);
  }
}

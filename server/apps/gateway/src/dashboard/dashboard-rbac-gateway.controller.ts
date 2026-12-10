import { Body, Controller, Get, Headers, Inject, Param, ParseIntPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, type Observable } from 'rxjs';
import {
  AuditLogQueryDto,
  CreateFeatureDto,
  CreateRoleDto,
  DASHBOARD_CORE_PATTERNS,
  UpdateFeatureDto,
  UpdateRoleDto,
  UpdateRolePermissionsDto,
  type DashboardAuthenticatedUser,
} from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-rbac')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@SkipOrganizationCheck()
@Controller('api/rbac')
export class DashboardRbacGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get('roles')
  async roles(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_ROLES_LIST, { user }));
  }

  @Post('roles')
  async createRole(@Body() dto: CreateRoleDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_ROLES_CREATE, { dto, user }));
  }

  @Patch('roles/:id')
  async updateRole(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRoleDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_ROLES_UPDATE, { id, dto, user }));
  }

  @Get('features')
  async features(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_FEATURES_LIST, { user }));
  }

  @Get('me/permissions')
  async myPermissions(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_MY_PERMISSIONS, { user }));
  }

  @Post('features')
  async createFeature(@Body() dto: CreateFeatureDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_FEATURES_CREATE, { dto, user }));
  }

  @Patch('features/:id')
  async updateFeature(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateFeatureDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_FEATURES_UPDATE, { id, dto, user }));
  }

  @Get('roles/:id/permissions')
  async rolePermissions(@Param('id', ParseIntPipe) id: number, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_ROLE_PERMISSIONS_GET, { id, user }));
  }

  @Patch('roles/:id/permissions')
  async patchRolePermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
    @Headers('x-forwarded-for') forwardedFor?: string,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_ROLE_PERMISSIONS_UPDATE, { id, dto, user, ip: forwardedFor?.split(',')[0]?.trim() }));
  }

  @Put('roles/:id/permissions')
  async putRolePermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
    @Headers('x-forwarded-for') forwardedFor?: string,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_ROLE_PERMISSIONS_UPDATE, { id, dto, user, ip: forwardedFor?.split(',')[0]?.trim() }));
  }

  @Get('audit-logs')
  async auditLogs(@Query() query: AuditLogQueryDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.RBAC_AUDIT_LOGS_LIST, { query, user }));
  }

  private async envelope<T>(observable: Observable<T>) {
    return { success: true, data: await firstValueFrom(observable) };
  }
}

import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { CreateOrganizationDto, DASHBOARD_CORE_PATTERNS, UpdateOrganizationDto } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';
import type { DashboardAuthenticatedUser } from '@app/common';

@ApiTags('dashboard-organizations')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@SkipOrganizationCheck()
@Controller('api/organizations')
export class DashboardOrganizationsGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_LIST, { user })) };
  }

  @Get(':id')
  async get(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_GET, { id, user })) };
  }

  @Post()
  async create(@Body() dto: CreateOrganizationDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_CREATE, { dto, user })) };
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateOrganizationDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_UPDATE, { id, dto, user })) };
  }

  @Delete(':id')
  async delete(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ORGANIZATIONS_DELETE, { id, user }));
    return { success: true, data: { deleted: true } };
  }
}

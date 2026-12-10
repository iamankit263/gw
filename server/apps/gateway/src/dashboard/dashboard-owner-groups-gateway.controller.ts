import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { CreateOwnerGroupDto, DASHBOARD_CORE_PATTERNS, UpdateOwnerGroupDto, type DashboardAuthenticatedUser } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';
import { ParseBigintIdPipe } from './parse-bigint-id.pipe.js';

@ApiTags('dashboard-owner-groups')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/owner-groups')
export class DashboardOwnerGroupsGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_LIST, { user })) };
  }

  @Get(':id')
  async get(@Param('id', ParseBigintIdPipe) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_GET, { id, user })) };
  }

  @Post()
  async create(@Body() dto: CreateOwnerGroupDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_CREATE, { dto, user })) };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseBigintIdPipe) id: string,
    @Body() dto: UpdateOwnerGroupDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_UPDATE, { id, dto, user })) };
  }

  @Delete(':id')
  async delete(@Param('id', ParseBigintIdPipe) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.OWNER_GROUPS_DELETE, { id, user }));
    return { success: true, data: { deleted: true } };
  }
}

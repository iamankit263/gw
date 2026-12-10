import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { CreateAccountMappingDto, DASHBOARD_CORE_PATTERNS, UpdateAccountMappingDto, type DashboardAuthenticatedUser } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';
import { ParseBigintIdPipe } from './parse-bigint-id.pipe.js';

@ApiTags('dashboard-account-mappings')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/account-mappings')
export class DashboardAccountMappingsGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_LIST, { user })) };
  }

  @Get(':id')
  async get(@Param('id', ParseBigintIdPipe) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_GET, { id, user })) };
  }

  @Post()
  async create(@Body() dto: CreateAccountMappingDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_CREATE, { dto, user })) };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseBigintIdPipe) id: string,
    @Body() dto: UpdateAccountMappingDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_UPDATE, { id, dto, user })) };
  }

  @Delete(':id')
  async delete(@Param('id', ParseBigintIdPipe) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ACCOUNT_MAPPINGS_DELETE, { id, user }));
    return { success: true, data: { deleted: true } };
  }
}

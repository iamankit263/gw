import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { CreateLegalEntityDto, DASHBOARD_CORE_PATTERNS, UpdateLegalEntityDto, type DashboardAuthenticatedUser } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-legal-entities')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/legal-entities')
export class DashboardLegalEntitiesGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_LIST, { user })) };
  }

  @Get(':id')
  async get(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_GET, { id, user })) };
  }

  @Post()
  async create(@Body() dto: CreateLegalEntityDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_CREATE, { dto, user })) };
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLegalEntityDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_UPDATE, { id, dto, user })) };
  }

  @Delete(':id')
  async delete(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LEGAL_ENTITIES_DELETE, { id, user }));
    return { success: true, data: { deleted: true } };
  }
}

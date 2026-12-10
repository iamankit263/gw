import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  CreateLocationDto,
  DASHBOARD_CORE_PATTERNS,
  SaveLocationProfileSectionDto,
  UpdateLocationDto,
  type DashboardAuthenticatedUser,
} from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-locations')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/locations')
export class DashboardLocationsGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list(@Query('legalEntityId', new ParseUUIDPipe({ optional: true })) legalEntityId: string | undefined, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATIONS_LIST, { legalEntityId, user })) };
  }

  @Get(':id')
  async get(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATIONS_GET, { id, user })) };
  }

  @Get(':id/profile/:section')
  async profileSection(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('section') section: string,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATION_PROFILE_GET, { id, section, user })) };
  }

  @Put(':id/profile/:section')
  async saveProfileSection(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('section') section: string,
    @Body() dto: SaveLocationProfileSectionDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return {
      success: true,
      data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATION_PROFILE_SAVE, { id, section, notes: dto.notes, user })),
    };
  }

  @Post()
  async create(@Body() dto: CreateLocationDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATIONS_CREATE, { dto, user })) };
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLocationDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATIONS_UPDATE, { id, dto, user })) };
  }

  @Delete(':id')
  async delete(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.LOCATIONS_DELETE, { id, user }));
    return { success: true, data: { deleted: true } };
  }
}

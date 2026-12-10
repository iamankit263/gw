import { Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  CreateRollupSourceDto,
  CreateSourceMappingDto,
  CreateSourceTypeDto,
  DASHBOARD_CORE_PATTERNS,
  RollupPaginationQueryDto,
  ToggleSourceTypeDto,
  UpdateRollupSourceDto,
  UpdateSourceMappingDto,
  UpdateSourceTypeDto,
  type DashboardAuthenticatedUser,
} from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-rollup')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/rollup')
export class DashboardRollupGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get('source-types')
  async listSourceTypes(@Query() query: RollupPaginationQueryDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_LIST, { query, user })) };
  }

  @Get('source-types/active')
  async listActiveSourceTypes() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_ACTIVE, {})) };
  }

  @Post('source-types')
  async createSourceType(@Body() dto: CreateSourceTypeDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_CREATE, { dto, user })) };
  }

  @Patch('source-types/:id')
  async updateSourceType(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSourceTypeDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_UPDATE, { id, dto, user })) };
  }

  @Patch('source-types/:id/active')
  async toggleSourceType(@Param('id', ParseIntPipe) id: number, @Body() dto: ToggleSourceTypeDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCE_TYPES_TOGGLE, { id, isActive: dto.isActive, user })) };
  }

  @Get('sources')
  async listSources(@Query() query: RollupPaginationQueryDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCES_LIST, { query })) };
  }

  @Post('sources')
  async createSource(@Body() dto: CreateRollupSourceDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCES_CREATE, { dto, user })) };
  }

  @Patch('sources/:id')
  async updateSource(@Param('id') id: string, @Body() dto: UpdateRollupSourceDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_SOURCES_UPDATE, { id, dto, user })) };
  }

  @Get('mappings')
  async listMappings(@Query() query: RollupPaginationQueryDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_MAPPINGS_LIST, { query })) };
  }

  @Post('mappings')
  async createMapping(@Body() dto: CreateSourceMappingDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_MAPPINGS_CREATE, { dto, user })) };
  }

  @Patch('mappings/:guestySource')
  async updateMapping(@Param('guestySource') guestySource: string, @Body() dto: UpdateSourceMappingDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return {
      success: true,
      data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.ROLLUP_MAPPINGS_UPDATE, { guestySource: decodeURIComponent(guestySource), dto, user })),
    };
  }
}

import { Controller, Get, Inject, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { DASHBOARD_CORE_PATTERNS, GetDailySummaryQueryDto, GetExtractionRunsQueryDto } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';

@ApiTags('dashboard-extraction-monitoring')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@SkipOrganizationCheck()
@Controller('api/extraction-monitoring')
export class DashboardExtractionMonitoringGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get('overview')
  async overview() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.EXTRACTION_OVERVIEW, {})) };
  }

  @Get('daily-summary')
  async dailySummary(@Query() filters: GetDailySummaryQueryDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.EXTRACTION_DAILY_SUMMARY, { filters })) };
  }

  @Get('runs')
  async runs(@Query() filters: GetExtractionRunsQueryDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.EXTRACTION_RUNS, { filters })) };
  }

  @Get('filter-options')
  async filterOptions() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.EXTRACTION_FILTER_OPTIONS, {})) };
  }

  @Get('runs/:id')
  async runById(@Param('id', ParseIntPipe) id: number) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.EXTRACTION_RUN_GET, { id })) };
  }

  @Get('runs/:id/events')
  async runEvents(@Param('id', ParseIntPipe) id: number) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.EXTRACTION_RUN_EVENTS, { id })) };
  }
}

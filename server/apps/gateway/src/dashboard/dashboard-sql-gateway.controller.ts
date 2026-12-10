import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { DASHBOARD_CORE_PATTERNS, SqlQueryDto } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';

@ApiTags('dashboard-sql')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@SkipOrganizationCheck()
@Controller('api/sql')
export class DashboardSqlGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get('tables')
  async listTables() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.SQL_LIST_TABLES, {})) };
  }

  @Post('query')
  @HttpCode(HttpStatus.OK)
  async runQuery(@Body() query: SqlQueryDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.SQL_RUN_QUERY, { sql: query.sql })) };
  }

  @Post('query/export')
  @HttpCode(HttpStatus.OK)
  async exportQuery(@Body() query: SqlQueryDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.SQL_EXPORT_QUERY, { sql: query.sql })) };
  }
}

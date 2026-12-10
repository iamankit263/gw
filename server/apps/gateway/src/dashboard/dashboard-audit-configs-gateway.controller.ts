import { Body, Controller, Get, Inject, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { CreateAuditConfigDto, DASHBOARD_CORE_PATTERNS, UpdateAuditConfigDto, UpsertAuditConfigFieldsDto } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { ParseBigintIdPipe } from './parse-bigint-id.pipe.js';

@ApiTags('dashboard-audit-configs')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/audit-configs')
export class DashboardAuditConfigsGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIGS_LIST, {})) };
  }

  @Post()
  async create(@Body() dto: CreateAuditConfigDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIGS_CREATE, { dto })) };
  }

  @Patch(':id')
  async update(@Param('id', ParseBigintIdPipe) id: string, @Body() dto: UpdateAuditConfigDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIGS_UPDATE, { id, dto })) };
  }

  @Get(':auditConfigId/fields')
  async listFields(@Param('auditConfigId', ParseBigintIdPipe) auditConfigId: string) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIG_FIELDS_LIST, { auditConfigId })) };
  }

  @Put(':auditConfigId/fields')
  async upsertFields(@Param('auditConfigId', ParseBigintIdPipe) auditConfigId: string, @Body() dto: UpsertAuditConfigFieldsDto) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIG_FIELDS_UPSERT, { auditConfigId, dto })) };
  }
}

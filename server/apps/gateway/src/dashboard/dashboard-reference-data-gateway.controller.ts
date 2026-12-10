import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { DASHBOARD_CORE_PATTERNS } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';

@ApiTags('dashboard-reference-data')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api')
export class DashboardReferenceDataGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get('segments')
  async segments() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.SEGMENTS_LIST, {})) };
  }

  @Get('divisions')
  async divisions() {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.DIVISIONS_LIST, {})) };
  }
}

import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { DASHBOARD_CORE_PATTERNS } from '@app/common';

@ApiTags('dashboard-health')
@Controller('api/dashboard/health')
export class DashboardHealthGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async check() {
    const result = await firstValueFrom(this.coreClient.send<{ status: string }>(DASHBOARD_CORE_PATTERNS.HEALTH, {}));
    return { success: true, ...result };
  }
}

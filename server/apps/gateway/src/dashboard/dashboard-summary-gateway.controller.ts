import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { DashboardAuthenticatedUser } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-summary')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@SkipOrganizationCheck()
@Controller('api/dashboard')
export class DashboardSummaryGatewayController {
  @Get('summary')
  getSummary(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return {
      success: true,
      data: {
        displayName: user.name ?? user.preferredUsername ?? 'User',
        email: user.preferredUsername ?? null,
        tenantId: user.tid,
        roles: user.roles,
      },
    };
  }
}

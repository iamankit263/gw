import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  CreateFranchiseOnboardingDraftDto,
  DASHBOARD_CORE_PATTERNS,
  SaveOnboardingConfigurationDto,
  UpdateFranchiseOnboardingAgreementDto,
  type DashboardAuthenticatedUser,
} from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-franchise-onboarding')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/franchise-onboarding')
export class DashboardFranchiseOnboardingGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get()
  async list(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_LIST, { user })) };
  }

  @Post()
  async create(@Body() dto: CreateFranchiseOnboardingDraftDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_CREATE, { dto, user })) };
  }

  @Patch(':id/agreement')
  async agreement(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateFranchiseOnboardingAgreementDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_SAVE_AGREEMENT, { id, dto, user })) };
  }

  @Patch(':id/configuration')
  async configuration(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SaveOnboardingConfigurationDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_SAVE_CONFIGURATION, { id, dto, user })) };
  }

  @Post(':id/complete')
  async complete(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_COMPLETE, { id, user })) };
  }

  @Delete(':id')
  async delete(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_ONBOARDING_DELETE, { id, user }));
    return { success: true, data: { deleted: true } };
  }
}

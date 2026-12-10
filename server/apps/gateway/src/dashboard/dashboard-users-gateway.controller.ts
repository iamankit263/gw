import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { DASHBOARD_AUTH_PATTERNS, DashboardCreateUserDto, DashboardUpdateUserDto } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';
import { CurrentDashboardSessionToken } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-users')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@SkipOrganizationCheck()
@Controller('api/users')
export class DashboardUsersGatewayController {
  constructor(@Inject('AUTH_SERVICE') private readonly authClient: ClientProxy) {}

  @Get('options')
  async options(@CurrentDashboardSessionToken() token: string) {
    return { success: true, data: await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.USERS_OPTIONS, { token })) };
  }

  @Get()
  async list(@CurrentDashboardSessionToken() token: string) {
    return { success: true, data: await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.USERS_LIST, { token })) };
  }

  @Get(':id')
  async get(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardSessionToken() token: string) {
    return { success: true, data: await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.USERS_GET, { token, id })) };
  }

  @Post()
  async create(@Body() dto: DashboardCreateUserDto, @CurrentDashboardSessionToken() token: string) {
    return { success: true, data: await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.USERS_CREATE, { token, dto })) };
  }

  @Put(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DashboardUpdateUserDto,
    @CurrentDashboardSessionToken() token: string,
  ) {
    return { success: true, data: await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.USERS_UPDATE, { token, id, dto })) };
  }
}

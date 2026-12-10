import { BadRequestException, Body, Controller, Delete, Get, Inject, Injectable, Param, ParseUUIDPipe, Post, Put, Query, UseGuards, type PipeTransform } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { ApplyAutoPopulateDto, brandIdPattern, BrandLocationDto, DASHBOARD_CORE_PATTERNS, ProposalQueryDto, type DashboardAuthenticatedUser } from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@Injectable()
class ParseBrandIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!brandIdPattern.test(value)) throw new BadRequestException('Brand id is invalid');
    return value;
  }
}

@ApiTags('dashboard-guesty')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/guesty')
export class DashboardGuestyBrandGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Get('overview')
  async overview(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_OVERVIEW, { user })) };
  }

  @Post('brands/:brandId/location')
  async map(@Param('brandId', new ParseBrandIdPipe()) brandId: string, @Body() dto: BrandLocationDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_MAP, { brandId, locationId: dto.locationId, user })) };
  }

  @Put('brands/:brandId/location')
  async move(@Param('brandId', new ParseBrandIdPipe()) brandId: string, @Body() dto: BrandLocationDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_MOVE, { brandId, locationId: dto.locationId, user })) };
  }

  @Delete('brands/:brandId/location')
  async unmap(@Param('brandId', new ParseBrandIdPipe()) brandId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_UNMAP, { brandId, user })) };
  }

  @Put('brands/:brandId/default')
  async setDefault(@Param('brandId', new ParseBrandIdPipe()) brandId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_SET_DEFAULT, { brandId, user })) };
  }

  @Get('locations/:locationId/brands')
  async locationState(@Param('locationId', new ParseUUIDPipe()) locationId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_LOCATION_STATE, { locationId, user })) };
  }

  @Get('locations/:locationId/autopopulate')
  async proposal(@Param('locationId', new ParseUUIDPipe()) locationId: string, @Query() query: ProposalQueryDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return { success: true, data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_PROPOSAL, { locationId, brandId: query.brandId, user })) };
  }

  @Post('locations/:locationId/autopopulate')
  async apply(@Param('locationId', new ParseUUIDPipe()) locationId: string, @Body() dto: ApplyAutoPopulateDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return {
      success: true,
      data: await firstValueFrom(this.coreClient.send(DASHBOARD_CORE_PATTERNS.GUESTY_APPLY_AUTOPOPULATE, { locationId, brandId: dto.brandId, fields: dto.fields, user })),
    };
  }
}

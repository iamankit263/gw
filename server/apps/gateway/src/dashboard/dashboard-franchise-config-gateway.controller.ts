import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, type Observable } from 'rxjs';
import {
  DASHBOARD_CORE_PATTERNS,
  GmfVersionDto,
  GuestServiceSetupDto,
  GuestServiceVersionDto,
  RatesSetupDto,
  RateVersionDto,
  ReservationSourceDto,
  TrustVersionDto,
  UpdateCorpFranchiseDto,
  type DashboardAuthenticatedUser,
} from '@app/common';
import { DashboardAuthGuard } from './dashboard-auth.guard.js';
import { CurrentDashboardUser } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-franchise-config')
@ApiBearerAuth()
@UseGuards(DashboardAuthGuard)
@Controller('api/franchise')
export class DashboardFranchiseConfigGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  private async envelope<T>(observable: Observable<T>) {
    return { success: true, data: await firstValueFrom(observable) };
  }

  @Get('franchises/:id')
  record(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RECORD_GET, { id, user }));
  }

  @Put('franchises/:id')
  updateRecord(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateCorpFranchiseDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RECORD_UPDATE, { id, dto, user }));
  }

  @Get('franchises/:id/gmf-defaults')
  gmfDefaults(@Param('id', new ParseUUIDPipe()) id: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_DEFAULTS, { id, user }));
  }

  @Post('franchises/:id/trust-config')
  createTrust(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: TrustVersionDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_TRUST_SAVE, { id, configId: null, dto, user }));
  }

  @Put('franchises/:id/trust-config/:configId')
  updateTrust(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('configId', new ParseUUIDPipe()) configId: string,
    @Body() dto: TrustVersionDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_TRUST_SAVE, { id, configId, dto, user }));
  }

  @Delete('franchises/:id/trust-config/:configId')
  deleteTrust(@Param('id', new ParseUUIDPipe()) id: string, @Param('configId', new ParseUUIDPipe()) configId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_TRUST_DELETE, { id, configId, user }));
  }

  @Post('franchises/:id/rate-config/:rateType')
  createRate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('rateType') rateType: string,
    @Body() dto: RateVersionDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATE_SAVE, { id, rateType, configId: null, dto, user }));
  }

  @Put('franchises/:id/rate-config/:rateType/:configId')
  updateRate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('rateType') rateType: string,
    @Param('configId', new ParseUUIDPipe()) configId: string,
    @Body() dto: RateVersionDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATE_SAVE, { id, rateType, configId, dto, user }));
  }

  @Delete('franchises/:id/rate-config/:rateType/:configId')
  deleteRate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('rateType') rateType: string,
    @Param('configId', new ParseUUIDPipe()) configId: string,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATE_DELETE, { id, rateType, configId, user }));
  }

  @Post('franchises/:id/gs-config')
  createGuestService(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: GuestServiceVersionDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_SAVE, { id, configId: null, dto, user }));
  }

  @Put('franchises/:id/gs-config/:configId')
  updateGuestService(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('configId', new ParseUUIDPipe()) configId: string,
    @Body() dto: GuestServiceVersionDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_SAVE, { id, configId, dto, user }));
  }

  @Delete('franchises/:id/gs-config/:configId')
  deleteGuestService(@Param('id', new ParseUUIDPipe()) id: string, @Param('configId', new ParseUUIDPipe()) configId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_DELETE, { id, configId, user }));
  }

  @Post('franchises/:id/gmf-config')
  createGmf(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: GmfVersionDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_SAVE, { id, configId: null, dto, user }));
  }

  @Put('franchises/:id/gmf-config/:configId')
  updateGmf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('configId', new ParseUUIDPipe()) configId: string,
    @Body() dto: GmfVersionDto,
    @CurrentDashboardUser() user: DashboardAuthenticatedUser,
  ) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_SAVE, { id, configId, dto, user }));
  }

  @Delete('franchises/:id/gmf-config/:configId')
  deleteGmf(@Param('id', new ParseUUIDPipe()) id: string, @Param('configId', new ParseUUIDPipe()) configId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GMF_DELETE, { id, configId, user }));
  }

  @Get('reservation-sources')
  reservationSources(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCES, { user }));
  }

  @Get('reservation-sources/master')
  reservationSourceMaster(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCE_MASTER, { user }));
  }

  @Post('reservation-sources')
  createReservationSource(@Body() dto: ReservationSourceDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCE_SAVE, { sourceId: null, dto, user }));
  }

  @Put('reservation-sources/:sourceId')
  updateReservationSource(@Param('sourceId', new ParseUUIDPipe()) sourceId: string, @Body() dto: ReservationSourceDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RESERVATION_SOURCE_SAVE, { sourceId, dto, user }));
  }

  @Get('config-defaults/setups')
  setups(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_SETUPS_LIST, { user }));
  }

  @Get('config-defaults/rates-setups')
  ratesSetups(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_SETUPS_LIST, { configType: 'rates', user }));
  }

  @Post('config-defaults/rates-setups')
  createRatesSetup(@Body() dto: RatesSetupDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATES_SETUP_SAVE, { setupId: null, dto, user }));
  }

  @Put('config-defaults/rates-setups/:setupId')
  updateRatesSetup(@Param('setupId', new ParseUUIDPipe()) setupId: string, @Body() dto: RatesSetupDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_RATES_SETUP_SAVE, { setupId, dto, user }));
  }

  @Get('config-defaults/guest-service-setups')
  guestServiceSetups(@CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_SETUPS_LIST, { configType: 'guest_service_fee', user }));
  }

  @Post('config-defaults/guest-service-setups')
  createGuestServiceSetup(@Body() dto: GuestServiceSetupDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_SETUP_SAVE, { setupId: null, dto, user }));
  }

  @Put('config-defaults/guest-service-setups/:setupId')
  updateGuestServiceSetup(@Param('setupId', new ParseUUIDPipe()) setupId: string, @Body() dto: GuestServiceSetupDto, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_GS_SETUP_SAVE, { setupId, dto, user }));
  }

  @Post('config-defaults/setups/:setupId/default')
  setDefaultSetup(@Param('setupId', new ParseUUIDPipe()) setupId: string, @CurrentDashboardUser() user: DashboardAuthenticatedUser) {
    return this.envelope(this.coreClient.send(DASHBOARD_CORE_PATTERNS.FRANCHISE_SETUP_SET_DEFAULT, { setupId, user }));
  }
}

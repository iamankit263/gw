import { Body, Controller, Get, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import type { Request, Response } from 'express';
import { firstValueFrom } from 'rxjs';
import {
  DASHBOARD_AUTH_PATTERNS,
  DashboardEmailDto,
  DashboardLoginDto,
  DashboardNewPasswordDto,
  DashboardResetPasswordDto,
  DashboardSignupDto,
  DashboardVerifyEmailDto,
} from '@app/common';
import { ConfigService } from '@nestjs/config';
import { DashboardAuthGuard, DASHBOARD_SESSION_COOKIE } from './dashboard-auth.guard.js';
import { SkipOrganizationCheck } from './skip-organization-check.decorator.js';
import { CurrentDashboardSessionToken } from './current-dashboard-user.decorator.js';

@ApiTags('dashboard-auth')
@SkipOrganizationCheck()
@Controller('api/auth')
export class DashboardAuthGatewayController {
  constructor(
    @Inject('AUTH_SERVICE') private readonly authClient: ClientProxy,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  async login(@Body() dto: DashboardLoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await firstValueFrom(this.authClient.send<{ token: string; user: unknown }>(DASHBOARD_AUTH_PATTERNS.LOGIN, dto));
    this.setSessionCookie(res, result.token);
    return { success: true, data: result.user };
  }

  @Post('new-password')
  async newPassword(@Body() dto: DashboardNewPasswordDto, @Res({ passthrough: true }) res: Response) {
    const result = await firstValueFrom(this.authClient.send<{ token: string; user: unknown }>(DASHBOARD_AUTH_PATTERNS.NEW_PASSWORD, dto));
    this.setSessionCookie(res, result.token);
    return { success: true, data: result.user };
  }

  @Post('signup')
  async signup(@Body() dto: DashboardSignupDto) {
    await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.SIGNUP, dto));
    return { success: true, message: 'If the address is eligible, a verification code has been sent.' };
  }

  @Post('verify-email')
  async verifyEmail(@Body() dto: DashboardVerifyEmailDto) {
    await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.VERIFY_EMAIL, dto));
    return { success: true, message: 'Email verified. You can now sign in.' };
  }

  @Post('resend-verification')
  async resendVerification(@Body() dto: DashboardEmailDto) {
    await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.RESEND_VERIFICATION, dto));
    return { success: true, message: 'If the account exists, a new code has been sent.' };
  }

  @Post('forgot-password')
  async forgotPassword(@Body() dto: DashboardEmailDto) {
    await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.FORGOT_PASSWORD, dto));
    return { success: true, message: 'If the account exists, a reset code has been sent.' };
  }

  @Post('reset-password')
  async resetPassword(@Body() dto: DashboardResetPasswordDto) {
    await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.RESET_PASSWORD, dto));
    return { success: true, message: 'Password updated. You can now sign in.' };
  }

  @Post('refresh')
  @UseGuards(DashboardAuthGuard)
  async refresh(@CurrentDashboardSessionToken() token: string) {
    const user = await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.REFRESH, { token }));
    return { success: true, data: user };
  }

  @Get('me')
  @UseGuards(DashboardAuthGuard)
  async me(@Req() request: Request & { dashboardUser?: unknown }) {
    return { success: true, data: request.dashboardUser };
  }

  @Post('logout')
  async logout(@Req() request: Request, @Res({ passthrough: true }) res: Response) {
    const token = request.cookies?.[DASHBOARD_SESSION_COOKIE] as string | undefined;
    if (token) await firstValueFrom(this.authClient.send(DASHBOARD_AUTH_PATTERNS.LOGOUT, { token }));
    res.clearCookie(DASHBOARD_SESSION_COOKIE, { path: '/' });
    return { success: true };
  }

  private setSessionCookie(res: Response, token: string): void {
    const ttlHours = Number(this.config.get('DASHBOARD_SESSION_TTL_HOURS') ?? 8);
    const sameSite = (this.config.get<string>('DASHBOARD_COOKIE_SAME_SITE') ?? 'lax') as 'lax' | 'strict' | 'none';
    const secure = this.config.get('NODE_ENV') === 'production' || sameSite === 'none';
    res.cookie(DASHBOARD_SESSION_COOKIE, token, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: ttlHours * 3600 * 1000,
    });
  }
}

import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import {
  DASHBOARD_AUTH_PATTERNS,
  type DashboardCreateUserDto,
  type DashboardEmailDto,
  type DashboardLoginDto,
  type DashboardNewPasswordDto,
  type DashboardResetPasswordDto,
  type DashboardSignupDto,
  type DashboardSsoCompleteDto,
  type DashboardUpdateUserDto,
  type DashboardVerifyEmailDto,
} from '@app/common';
import { AppError } from './utils/app-error.js';
import { DashboardAuthService } from './auth/dashboard-auth.service.js';
import { TokenValidator } from './auth/token-validator.js';
import { UserManagementService } from './users/user-management.service.js';

function rethrow(error: unknown): never {
  if (error instanceof AppError) {
    throw new RpcException({ status: error.statusCode, code: error.code, message: error.message });
  }
  throw new RpcException({ status: 500, message: 'Unable to process request' });
}

@Controller()
export class DashboardAuthController {
  constructor(
    private readonly auth: DashboardAuthService,
    private readonly validator: TokenValidator,
    private readonly users: UserManagementService,
  ) {}

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.LOGIN)
  async login(@Payload() dto: DashboardLoginDto) {
    try {
      const { token, user } = await this.auth.login(dto.username, dto.password);
      return { token, user: publicUser(user) };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.NEW_PASSWORD)
  async newPassword(@Payload() dto: DashboardNewPasswordDto) {
    try {
      const { token, user } = await this.auth.completeNewPassword(dto.username, dto.temporaryPassword, dto.newPassword);
      return { token, user: publicUser(user) };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.SIGNUP)
  async signup(@Payload() dto: DashboardSignupDto) {
    try {
      await this.auth.signUp(dto.email, dto.password);
      return { success: true };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.VERIFY_EMAIL)
  async verifyEmail(@Payload() dto: DashboardVerifyEmailDto) {
    try {
      await this.auth.verifyEmail(dto.email, dto.code);
      return { success: true };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.RESEND_VERIFICATION)
  async resendVerification(@Payload() dto: DashboardEmailDto) {
    await this.auth.resendVerification(dto.email);
    return { success: true };
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.FORGOT_PASSWORD)
  async forgotPassword(@Payload() dto: DashboardEmailDto) {
    await this.auth.forgotPassword(dto.email);
    return { success: true };
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.RESET_PASSWORD)
  async resetPassword(@Payload() dto: DashboardResetPasswordDto) {
    try {
      await this.auth.resetPassword(dto.email, dto.code, dto.newPassword);
      return { success: true };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.REFRESH)
  async refresh(@Payload() { token }: { token: string }) {
    try {
      const user = await this.auth.refresh(token);
      return publicUser(user);
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.LOGOUT)
  async logout(@Payload() { token }: { token: string }) {
    await this.auth.logout(token);
    return { success: true };
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.VALIDATE_SESSION)
  async validateSession(@Payload() { token }: { token: string }) {
    try {
      const user = await this.auth.validate(token);
      const actor = await this.users.resolveActor(user).catch(() => null);
      return {
        ...sessionUser(user, actor),
      };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.VALIDATE_BEARER)
  async validateBearer(@Payload() { bearerToken }: { bearerToken: string }) {
    try {
      return await this.validator.validate(bearerToken);
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.SSO_START)
  async ssoStart() {
    return this.auth.startSso();
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.SSO_COMPLETE)
  async ssoComplete(@Payload() dto: DashboardSsoCompleteDto & { stateCookie: string | null }) {
    try {
      const { token, user } = await this.auth.completeSso(dto.code, dto.state, dto.stateCookie);
      return { token, user: publicUser(user) };
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.USERS_LIST)
  async listUsers(@Payload() { token }: { token: string }) {
    try {
      const actor = await this.requireActor(token);
      return await this.users.list(actor);
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.USERS_OPTIONS)
  async userOptions(@Payload() { token }: { token: string }) {
    try {
      const actor = await this.requireActor(token);
      return await this.users.listOptions(actor);
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.USERS_GET)
  async getUser(@Payload() { token, id }: { token: string; id: string }) {
    try {
      const actor = await this.requireActor(token);
      return await this.users.get(actor, id);
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.USERS_CREATE)
  async createUser(@Payload() { token, dto }: { token: string; dto: DashboardCreateUserDto }) {
    try {
      const actor = await this.requireActor(token);
      return await this.users.create(actor, dto);
    } catch (error) {
      rethrow(error);
    }
  }

  @MessagePattern(DASHBOARD_AUTH_PATTERNS.USERS_UPDATE)
  async updateUser(@Payload() { token, id, dto }: { token: string; id: string; dto: DashboardUpdateUserDto }) {
    try {
      const actor = await this.requireActor(token);
      return await this.users.update(actor, id, dto);
    } catch (error) {
      rethrow(error);
    }
  }

  private async requireActor(token: string) {
    const user = await this.auth.validate(token);
    return this.users.resolveActor(user);
  }
}

function publicUser(user: { id: string; firstName: string; lastName: string; email: string }) {
  return { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email };
}

function sessionUser(
  user: { id: string; firstName: string; lastName: string; email: string; legalEntityId: string | null },
  actor: { role: { name: string }; canManageUsers: boolean } | null,
) {
  return {
    ...publicUser(user),
    role: actor?.role.name ?? null,
    canManageUsers: actor?.canManageUsers ?? false,
    legalEntityId: user.legalEntityId,
  };
}

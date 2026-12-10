import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientProxy } from '@nestjs/microservices';
import type { Request } from 'express';
import { firstValueFrom } from 'rxjs';
import { DASHBOARD_AUTH_PATTERNS, DASHBOARD_CORE_PATTERNS, hasPlatformOrganizationAccess, type DashboardAuthenticatedUser } from '@app/common';
import { SKIP_ORGANIZATION_CHECK } from './skip-organization-check.decorator.js';

export const DASHBOARD_SESSION_COOKIE = 'dashboard_session';

type DashboardRequest = Request & { dashboardUser?: DashboardAuthenticatedUser; dashboardSessionToken?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class DashboardAuthGuard implements CanActivate {
  constructor(
    @Inject('AUTH_SERVICE') private readonly authClient: ClientProxy,
    @Inject('CORE_SERVICE') private readonly coreClient: ClientProxy,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<DashboardRequest>();
    const sessionToken = request.cookies?.[DASHBOARD_SESSION_COOKIE] as string | undefined;

    let user: DashboardAuthenticatedUser;
    try {
      if (sessionToken) {
        const sessionUser = await firstValueFrom(
          this.authClient.send<DashboardAuthenticatedUserLike>(DASHBOARD_AUTH_PATTERNS.VALIDATE_SESSION, { token: sessionToken }),
        );
        user = toAuthenticatedUser(sessionUser);
        request.dashboardSessionToken = sessionToken;
      } else {
        const header = request.header('authorization');
        if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Authentication is required');
        user = await firstValueFrom(
          this.authClient.send<DashboardAuthenticatedUser>(DASHBOARD_AUTH_PATTERNS.VALIDATE_BEARER, {
            bearerToken: header.slice('Bearer '.length).trim(),
          }),
        );
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Authentication is required');
    }

    const skipOrganizationCheck = this.reflector.getAllAndOverride<boolean>(SKIP_ORGANIZATION_CHECK, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!skipOrganizationCheck) {
      const organizationId = request.header('x-organization-id')?.trim();
      if (!organizationId) {
        throw new BadRequestException('Select an organization before using the workspace');
      }
      if (!UUID_RE.test(organizationId)) {
        throw new BadRequestException('The selected organization is invalid');
      }
      if (!hasPlatformOrganizationAccess(user.roles)) {
        const allowed = await firstValueFrom(
          this.coreClient.send<boolean>(DASHBOARD_CORE_PATTERNS.ORGANIZATION_ACCESS_CHECK, { userId: user.oid, organizationId, user }),
        );
        if (!allowed) throw new ForbiddenException('You do not have access to this organization');
      }
      user = { ...user, organizationId };
    }

    request.dashboardUser = user;
    return true;
  }
}

/** The session-validation pattern returns a session-shaped user (role/canManageUsers), not the roles[]/scopes[] shape. */
type DashboardAuthenticatedUserLike = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string | null;
  canManageUsers: boolean;
  legalEntityId: string | null;
};

function toAuthenticatedUser(user: DashboardAuthenticatedUserLike): DashboardAuthenticatedUser {
  return {
    oid: user.id,
    tid: 'dashboard',
    name: `${user.firstName} ${user.lastName}`.trim(),
    preferredUsername: user.email,
    roles: user.role ? [user.role] : [],
    scopes: [],
  };
}

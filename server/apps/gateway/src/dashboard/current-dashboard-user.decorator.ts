import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { DashboardAuthenticatedUser } from '@app/common';

type DashboardRequest = Request & { dashboardUser?: DashboardAuthenticatedUser; dashboardSessionToken?: string };

export const CurrentDashboardUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): DashboardAuthenticatedUser => {
  const request = ctx.switchToHttp().getRequest<DashboardRequest>();
  if (!request.dashboardUser) throw new Error('DashboardAuthGuard must run before @CurrentDashboardUser is used');
  return request.dashboardUser;
});

export const CurrentDashboardSessionToken = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<DashboardRequest>();
  if (!request.dashboardSessionToken) throw new Error('A dashboard session cookie is required for this route');
  return request.dashboardSessionToken;
});

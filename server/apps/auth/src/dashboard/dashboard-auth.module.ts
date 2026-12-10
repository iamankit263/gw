import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardAuthController } from './dashboard-auth.controller.js';
import { DashboardAuthService } from './auth/dashboard-auth.service.js';
import { TokenValidator } from './auth/token-validator.js';
import { DASHBOARD_IDENTITY_PROVIDER } from './auth/identity-provider.token.js';
import { CognitoIdentityProvider } from './identity/cognito-identity.provider.js';
import { MockIdentityProvider } from './identity/mock-identity.provider.js';
import type { IdentityProvider } from './identity/identity-provider.js';
import { UserManagementService } from './users/user-management.service.js';
import { DashboardUserEntity } from './entities/dashboard-user.entity.js';
import { DashboardUserRepository } from './repositories/dashboard-user.repository.js';
import { DashboardAuthSessionRepository } from './repositories/dashboard-auth-session.repository.js';
import { DashboardLegalEntityLookupRepository, DashboardRoleRepository } from './repositories/dashboard-role.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([DashboardUserEntity])],
  controllers: [DashboardAuthController],
  providers: [
    DashboardAuthService,
    UserManagementService,
    DashboardUserRepository,
    DashboardAuthSessionRepository,
    DashboardRoleRepository,
    DashboardLegalEntityLookupRepository,
    {
      provide: TokenValidator,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new TokenValidator({
          tenantId: config.get('DASHBOARD_MS_TENANT_ID') ?? '',
          clientId: config.get('DASHBOARD_MS_CLIENT_ID') ?? '',
          audience: config.get('DASHBOARD_MS_AUDIENCE') ?? '',
          requiredScope: config.get('DASHBOARD_MS_REQUIRED_SCOPE') ?? '',
          allowedRoles: String(config.get('DASHBOARD_MS_ALLOWED_ROLES') ?? '')
            .split(',')
            .map((role) => role.trim())
            .filter(Boolean),
        }),
    },
    {
      provide: DASHBOARD_IDENTITY_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): IdentityProvider => {
        if (config.get('DASHBOARD_COGNITO_PROVIDER') === 'aws') {
          return new CognitoIdentityProvider({
            region: config.get('DASHBOARD_COGNITO_REGION') ?? '',
            userPoolId: config.get('DASHBOARD_COGNITO_USER_POOL_ID') ?? '',
            clientId: config.get('DASHBOARD_COGNITO_CLIENT_ID') ?? '',
            clientSecret: config.get('DASHBOARD_COGNITO_CLIENT_SECRET') || undefined,
            domain: config.get('DASHBOARD_COGNITO_DOMAIN') ?? '',
            ssoIdentityProvider: config.get('DASHBOARD_COGNITO_SSO_IDENTITY_PROVIDER') ?? 'Microsoft',
          });
        }
        const mock = new MockIdentityProvider(
          config.get('DASHBOARD_SESSION_SECRET') ?? 'dev-dashboard-secret',
          undefined,
          config.get('DASHBOARD_DEFAULT_ADMIN_EMAIL') ?? 'admin@grandwelcome.com',
        );
        mock.seedUser(
          config.get('DASHBOARD_DEFAULT_ADMIN_EMAIL') ?? 'admin@grandwelcome.com',
          config.get('DASHBOARD_DEFAULT_ADMIN_PASSWORD') ?? 'Admin@123456',
          'Admin User',
        );
        return mock;
      },
    },
  ],
  exports: [DashboardAuthService],
})
export class DashboardAuthModule {}

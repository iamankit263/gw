import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AuthGatewayController } from './auth-gateway.controller.js';
import { TasksGatewayController } from './tasks-gateway.controller.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { DashboardAuthGuard } from './dashboard/dashboard-auth.guard.js';
import { DashboardAuthGatewayController } from './dashboard/dashboard-auth-gateway.controller.js';
import { DashboardUsersGatewayController } from './dashboard/dashboard-users-gateway.controller.js';
import { DashboardOrganizationsGatewayController } from './dashboard/dashboard-organizations-gateway.controller.js';
import { DashboardHealthGatewayController } from './dashboard/dashboard-health-gateway.controller.js';
import { DashboardReferenceDataGatewayController } from './dashboard/dashboard-reference-data-gateway.controller.js';
import { DashboardLegalEntitiesGatewayController } from './dashboard/dashboard-legal-entities-gateway.controller.js';
import { DashboardOwnerGroupsGatewayController } from './dashboard/dashboard-owner-groups-gateway.controller.js';
import { DashboardLocationsGatewayController } from './dashboard/dashboard-locations-gateway.controller.js';
import { DashboardRbacGatewayController } from './dashboard/dashboard-rbac-gateway.controller.js';
import { DashboardAccountMappingsGatewayController } from './dashboard/dashboard-account-mappings-gateway.controller.js';
import { DashboardAuditConfigsGatewayController } from './dashboard/dashboard-audit-configs-gateway.controller.js';
import { DashboardExtractionMonitoringGatewayController } from './dashboard/dashboard-extraction-monitoring-gateway.controller.js';
import { DashboardRollupGatewayController } from './dashboard/dashboard-rollup-gateway.controller.js';
import { DashboardSqlGatewayController } from './dashboard/dashboard-sql-gateway.controller.js';
import { DashboardSummaryGatewayController } from './dashboard/dashboard-summary-gateway.controller.js';
import { DashboardFranchiseConfigGatewayController } from './dashboard/dashboard-franchise-config-gateway.controller.js';
import { DashboardFranchiseOnboardingGatewayController } from './dashboard/dashboard-franchise-onboarding-gateway.controller.js';
import { DashboardGuestyBrandGatewayController } from './dashboard/dashboard-guesty-brand-gateway.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
      }),
    }),
    ClientsModule.registerAsync([
      {
        name: 'AUTH_SERVICE',
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.TCP,
          options: {
            host: config.get('AUTH_TCP_HOST'),
            port: Number(config.get('AUTH_TCP_PORT')),
          },
        }),
      },
      {
        name: 'CORE_SERVICE',
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.TCP,
          options: {
            host: config.get('CORE_TCP_HOST'),
            port: Number(config.get('CORE_TCP_PORT')),
          },
        }),
      },
    ]),
  ],
  controllers: [
    AuthGatewayController,
    TasksGatewayController,
    DashboardAuthGatewayController,
    DashboardUsersGatewayController,
    DashboardOrganizationsGatewayController,
    DashboardHealthGatewayController,
    DashboardReferenceDataGatewayController,
    DashboardLegalEntitiesGatewayController,
    DashboardOwnerGroupsGatewayController,
    DashboardLocationsGatewayController,
    DashboardRbacGatewayController,
    DashboardAccountMappingsGatewayController,
    DashboardAuditConfigsGatewayController,
    DashboardExtractionMonitoringGatewayController,
    DashboardRollupGatewayController,
    DashboardSqlGatewayController,
    DashboardSummaryGatewayController,
    DashboardFranchiseConfigGatewayController,
    DashboardFranchiseOnboardingGatewayController,
    DashboardGuestyBrandGatewayController,
  ],
  providers: [JwtAuthGuard, DashboardAuthGuard],
})
export class GatewayModule {}

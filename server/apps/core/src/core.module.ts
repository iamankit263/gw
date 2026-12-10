import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoreController } from './core.controller.js';
import { CoreService } from './core.service.js';
import { Task } from './entities/task.entity.js';
import { AuditLogEntity, FeatureEntity, RbacRoleEntity, UserLocationEntity, UserRoleAssignmentEntity } from './dashboard/entities/rbac.entity.js';
import { DashboardHealthController } from './dashboard/health/health.controller.js';
import { OrganizationModule } from './dashboard/organizations/organization.module.js';
import { ReferenceDataModule } from './dashboard/reference-data/reference-data.module.js';
import { LegalEntityModule } from './dashboard/legal-entities/legal-entity.module.js';
import { OwnerGroupModule } from './dashboard/owner-groups/owner-group.module.js';
import { LocationModule } from './dashboard/locations/location.module.js';
import { RbacModule } from './dashboard/rbac/rbac.module.js';
import { AccountMappingModule } from './dashboard/account-mappings/account-mapping.module.js';
import { AuditConfigModule } from './dashboard/audit-configs/audit-config.module.js';
import { ExtractionMonitoringModule } from './dashboard/extraction-monitoring/extraction-monitoring.module.js';
import { RollupModule } from './dashboard/rollup/rollup.module.js';
import { SqlModule } from './dashboard/sql/sql.module.js';
import { FranchiseConfigModule } from './dashboard/franchise-config/franchise-config.module.js';
import { FranchiseOnboardingModule } from './dashboard/franchise-onboarding/franchise-onboarding.module.js';
import { GuestyBrandModule } from './dashboard/guesty-brand/guesty-brand.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('DB_HOST'),
        port: Number(config.get('DB_PORT')),
        username: config.get('DB_USER'),
        password: config.get('DB_PASS'),
        database: config.get('DB_NAME'),
        schema: 'core',
        entities: [Task, RbacRoleEntity, FeatureEntity, UserRoleAssignmentEntity, UserLocationEntity, AuditLogEntity],
        synchronize: false,
      }),
    }),
    TypeOrmModule.forFeature([Task]),
    OrganizationModule,
    ReferenceDataModule,
    LegalEntityModule,
    OwnerGroupModule,
    LocationModule,
    RbacModule,
    AccountMappingModule,
    AuditConfigModule,
    ExtractionMonitoringModule,
    RollupModule,
    SqlModule,
    FranchiseConfigModule,
    FranchiseOnboardingModule,
    GuestyBrandModule,
  ],
  controllers: [CoreController, DashboardHealthController],
  providers: [CoreService],
})
export class CoreModule {}

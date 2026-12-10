import { Module } from '@nestjs/common';
import { FranchiseConfigController } from './franchise-config.controller.js';
import { FranchiseConfigService } from './franchise-config.service.js';
import { FranchiseConfigRepository } from './franchise-config.repository.js';
import { ConfigDefaultsRepository } from './config-defaults.repository.js';
import { RbacModule } from '../rbac/rbac.module.js';

@Module({
  imports: [RbacModule],
  controllers: [FranchiseConfigController],
  providers: [FranchiseConfigService, FranchiseConfigRepository, ConfigDefaultsRepository],
  exports: [FranchiseConfigRepository],
})
export class FranchiseConfigModule {}

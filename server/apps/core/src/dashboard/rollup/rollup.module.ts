import { Module } from '@nestjs/common';
import { RollupController } from './rollup.controller.js';
import { RollupService } from './rollup.service.js';
import { RbacModule } from '../rbac/rbac.module.js';

@Module({
  imports: [RbacModule],
  controllers: [RollupController],
  providers: [RollupService],
})
export class RollupModule {}

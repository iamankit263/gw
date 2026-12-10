import { Module } from '@nestjs/common';
import { GuestyBrandController } from './guesty-brand.controller.js';
import { GuestyBrandService } from './guesty-brand.service.js';
import { GuestyBrandRepository } from './guesty-brand.repository.js';
import { RbacModule } from '../rbac/rbac.module.js';

@Module({
  imports: [RbacModule],
  controllers: [GuestyBrandController],
  providers: [GuestyBrandService, GuestyBrandRepository],
  exports: [GuestyBrandRepository],
})
export class GuestyBrandModule {}

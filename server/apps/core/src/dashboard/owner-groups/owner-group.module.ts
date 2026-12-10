import { Module } from '@nestjs/common';
import { OwnerGroupController } from './owner-group.controller.js';
import { OwnerGroupService } from './owner-group.service.js';
import { OwnerGroupRepository } from './owner-group.repository.js';
import { LegalEntityModule } from '../legal-entities/legal-entity.module.js';

@Module({
  imports: [LegalEntityModule],
  controllers: [OwnerGroupController],
  providers: [OwnerGroupService, OwnerGroupRepository],
})
export class OwnerGroupModule {}

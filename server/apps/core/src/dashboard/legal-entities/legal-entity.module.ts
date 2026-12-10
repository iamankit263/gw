import { Module } from '@nestjs/common';
import { LegalEntityController } from './legal-entity.controller.js';
import { LegalEntityService } from './legal-entity.service.js';
import { LegalEntityRepository } from './legal-entity.repository.js';
import { DivisionLookupRepository } from './division-lookup.repository.js';

@Module({
  controllers: [LegalEntityController],
  providers: [LegalEntityService, LegalEntityRepository, DivisionLookupRepository],
  exports: [LegalEntityService],
})
export class LegalEntityModule {}

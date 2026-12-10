import { Module } from '@nestjs/common';
import { AuditConfigController } from './audit-config.controller.js';
import { AuditConfigRepository } from './audit-config.repository.js';
import { AuditConfigFieldRepository } from './audit-config-field.repository.js';

@Module({
  controllers: [AuditConfigController],
  providers: [AuditConfigRepository, AuditConfigFieldRepository],
})
export class AuditConfigModule {}

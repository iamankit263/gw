import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { DASHBOARD_CORE_PATTERNS, type CreateAuditConfigDto, type UpdateAuditConfigDto, type UpsertAuditConfigFieldsDto } from '@app/common';
import { AuditConfigRepository } from './audit-config.repository.js';
import { AuditConfigFieldRepository } from './audit-config-field.repository.js';

async function getOrNotFound(repo: AuditConfigRepository, id: string) {
  const found = await repo.findById(id);
  if (!found) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: `Audit config #${id} not found` });
  return found;
}

@Controller()
export class AuditConfigController {
  constructor(
    private readonly auditConfigs: AuditConfigRepository,
    private readonly auditConfigFields: AuditConfigFieldRepository,
  ) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIGS_LIST)
  list() {
    return this.auditConfigs.findAll();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIGS_CREATE)
  create(@Payload() { dto }: { dto: CreateAuditConfigDto }) {
    return this.auditConfigs.create(dto);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIGS_UPDATE)
  async update(@Payload() { id, dto }: { id: string; dto: UpdateAuditConfigDto }) {
    const updated = await this.auditConfigs.update(id, dto);
    if (!updated) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: `Audit config #${id} not found` });
    return updated;
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIG_FIELDS_LIST)
  async listFields(@Payload() { auditConfigId }: { auditConfigId: string }) {
    await getOrNotFound(this.auditConfigs, auditConfigId);
    return this.auditConfigFields.findAllByAuditConfigId(auditConfigId);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.AUDIT_CONFIG_FIELDS_UPSERT)
  async upsertFields(@Payload() { auditConfigId, dto }: { auditConfigId: string; dto: UpsertAuditConfigFieldsDto }) {
    await getOrNotFound(this.auditConfigs, auditConfigId);
    return this.auditConfigFields.upsertMany(auditConfigId, dto.fields);
  }
}

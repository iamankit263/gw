import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  LegalEntityRepository,
  type CreateLegalEntityInput,
  type LegalEntity,
  type UpdateLegalEntityInput,
} from './legal-entity.repository.js';
import { DivisionLookupRepository, validateDivisionForSegment } from './division-lookup.repository.js';

@Injectable()
export class LegalEntityService {
  constructor(
    private readonly repository: LegalEntityRepository,
    private readonly divisions: DivisionLookupRepository,
  ) {}

  list(organizationId?: string): Promise<LegalEntity[]> {
    return this.repository.findAll(organizationId);
  }

  async get(id: string, selectedOrganizationId: string): Promise<LegalEntity> {
    const entity = await this.repository.findById(id);
    if (!entity) throw notFound(id);
    assertOrganization(entity.organizationId, selectedOrganizationId);
    return entity;
  }

  async create(input: CreateLegalEntityInput, selectedOrganizationId: string): Promise<LegalEntity> {
    assertOrganization(input.organizationId, selectedOrganizationId);
    await this.assertDivisionMatchesSegment(input.segmentId, input.divisionId ?? null);
    return this.repository.create(input);
  }

  async update(id: string, input: UpdateLegalEntityInput, selectedOrganizationId: string): Promise<LegalEntity> {
    if (Object.keys(input).length === 0) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Provide at least one field to update' });
    }
    const current = await this.get(id, selectedOrganizationId);
    if (input.organizationId) assertOrganization(input.organizationId, selectedOrganizationId);
    if (input.segmentId !== undefined || input.divisionId !== undefined) {
      await this.assertDivisionMatchesSegment(
        input.segmentId ?? current.segmentId,
        input.divisionId !== undefined ? input.divisionId : current.divisionId,
      );
    }
    const updated = await this.repository.update(id, input);
    if (!updated) throw notFound(id);
    return updated;
  }

  async delete(id: string, selectedOrganizationId: string): Promise<void> {
    await this.get(id, selectedOrganizationId);
    if (!(await this.repository.delete(id))) throw notFound(id);
  }

  private async assertDivisionMatchesSegment(segmentId: string, divisionId: string | null): Promise<void> {
    const issue = validateDivisionForSegment(await this.divisions.findBySegment(segmentId), divisionId);
    if (issue) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Validation failed', details: [issue] });
    }
  }
}

function notFound(id: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message: `Legal entity #${id} not found` });
}

function assertOrganization(entityOrganizationId: string, selectedOrganizationId: string): void {
  if (entityOrganizationId !== selectedOrganizationId) {
    throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Legal entity not found' });
  }
}

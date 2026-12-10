import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  OwnerGroupRepository,
  type CreateOwnerGroupInput,
  type OwnerGroup,
  type UpdateOwnerGroupInput,
} from './owner-group.repository.js';
import { LegalEntityService } from '../legal-entities/legal-entity.service.js';

@Injectable()
export class OwnerGroupService {
  constructor(
    private readonly repository: OwnerGroupRepository,
    private readonly legalEntities: LegalEntityService,
  ) {}

  list(organizationId?: string): Promise<OwnerGroup[]> {
    return this.repository.findAll(organizationId);
  }

  async get(id: string, selectedOrganizationId: string): Promise<OwnerGroup> {
    const ownerGroup = await this.repository.findById(id);
    if (!ownerGroup) throw notFound(id);
    await this.assertEntitiesInOrganization(ownerGroup.legalEntityIds, selectedOrganizationId);
    return ownerGroup;
  }

  async create(input: CreateOwnerGroupInput, selectedOrganizationId: string): Promise<OwnerGroup> {
    await this.assertEntitiesInOrganization(input.legalEntityIds, selectedOrganizationId);
    return this.repository.create(input);
  }

  async update(id: string, input: UpdateOwnerGroupInput, selectedOrganizationId: string): Promise<OwnerGroup> {
    if (Object.keys(input).length === 0) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Provide at least one field to update' });
    }
    await this.get(id, selectedOrganizationId);
    if (input.legalEntityIds) await this.assertEntitiesInOrganization(input.legalEntityIds, selectedOrganizationId);
    const updated = await this.repository.update(id, input);
    if (!updated) throw notFound(id);
    return updated;
  }

  async delete(id: string, selectedOrganizationId: string): Promise<void> {
    await this.get(id, selectedOrganizationId);
    if (!(await this.repository.delete(id))) throw notFound(id);
  }

  private async assertEntitiesInOrganization(legalEntityIds: string[], organizationId: string): Promise<void> {
    for (const legalEntityId of legalEntityIds) {
      await this.legalEntities.get(legalEntityId, organizationId);
    }
  }
}

function notFound(id: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message: `Owner group #${id} not found` });
}

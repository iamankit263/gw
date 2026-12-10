import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { hasPlatformOrganizationAccess, type DashboardAuthenticatedUser } from '@app/common';
import {
  OrganizationRepository,
  type CreateOrganizationInput,
  type Organization,
  type UpdateOrganizationInput,
} from './organization.repository.js';

@Injectable()
export class OrganizationService {
  constructor(private readonly repository: OrganizationRepository) {}

  async listForUser(user: DashboardAuthenticatedUser): Promise<Organization[]> {
    if (hasPlatformOrganizationAccess(user.roles)) {
      return (await this.repository.findAll()).filter((organization) => organization.isActive);
    }
    return this.repository.findForUser(user.oid);
  }

  async getForUser(id: string, user: DashboardAuthenticatedUser): Promise<Organization> {
    const organizations = await this.listForUser(user);
    const organization = organizations.find((item) => item.id === id);
    if (!organization) throw notFound(id);
    return organization;
  }

  create(input: CreateOrganizationInput): Promise<Organization> {
    return this.repository.create(input);
  }

  async update(id: string, input: UpdateOrganizationInput): Promise<Organization> {
    if (Object.keys(input).length === 0) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Provide at least one field to update' });
    }
    const organization = await this.repository.update(id, input);
    if (!organization) throw notFound(id);
    return organization;
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repository.delete(id))) {
      throw notFound(id);
    }
  }

  async checkAccess(userId: string, organizationId: string, user: DashboardAuthenticatedUser): Promise<boolean> {
    return this.repository.userHasAccess(userId, organizationId, hasPlatformOrganizationAccess(user.roles));
  }
}

function notFound(id: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message: `Organization #${id} not found` });
}

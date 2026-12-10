import { Inject, Injectable, Optional } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { autoPopulateFields, type AutoPopulateField } from '@app/common';
import {
  LocationRepository,
  type CreateLocationStorageInput,
  type Location,
  type UpdateLocationStorageInput,
} from './location.repository.js';
import { GuestyCredentialsCipher } from '../shared/guesty-credentials-cipher.js';
import { LegalEntityService } from '../legal-entities/legal-entity.service.js';
import { GuestyBrandRepository } from '../guesty-brand/guesty-brand.repository.js';

export type CreateLocationInput = Omit<CreateLocationStorageInput, 'clientSecretEncrypted'> & { clientSecret?: string | null };
export type UpdateLocationInput = Omit<UpdateLocationStorageInput, 'clientSecretEncrypted'> & { clientSecret?: string | null };

@Injectable()
export class LocationService {
  constructor(
    private readonly repository: LocationRepository,
    @Inject(GuestyCredentialsCipher) private readonly credentialsCipher: GuestyCredentialsCipher,
    private readonly legalEntities: LegalEntityService,
    @Optional() private readonly brands?: GuestyBrandRepository,
  ) {}

  list(legalEntityId: string | undefined, organizationId: string): Promise<Location[]> {
    return this.repository.findAll(legalEntityId, organizationId);
  }

  async get(id: string, selectedOrganizationId: string): Promise<Location> {
    const location = await this.repository.findById(id);
    if (!location) throw notFound(id);
    await this.assertEntityInOrganization(location.legalEntityId, selectedOrganizationId);
    return location;
  }

  async create(input: CreateLocationInput, selectedOrganizationId: string): Promise<Location> {
    await this.assertEntityInOrganization(input.legalEntityId, selectedOrganizationId);
    const { clientSecret, ...fields } = input;
    return this.repository.create({
      ...fields,
      clientSecretEncrypted: clientSecret ? this.credentialsCipher.encrypt(clientSecret) : null,
    });
  }

  async update(id: string, input: UpdateLocationInput, selectedOrganizationId: string): Promise<Location> {
    const current = await this.get(id, selectedOrganizationId);
    if (input.legalEntityId) await this.assertEntityInOrganization(input.legalEntityId, selectedOrganizationId);

    const { clientSecret, ...fields } = input;
    const storageInput: UpdateLocationStorageInput = { ...fields };
    if (clientSecret === null) storageInput.clientSecretEncrypted = null;
    else if (clientSecret === '') {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Use null to clear the Guesty client secret' });
    } else if (clientSecret !== undefined) storageInput.clientSecretEncrypted = this.credentialsCipher.encrypt(clientSecret);

    if (Object.keys(storageInput).length === 0) {
      throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Provide at least one field to update' });
    }
    if (input.clientId !== undefined && clientSecret === undefined) {
      if (current.hasClientSecret && current.clientId !== input.clientId) {
        throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'Replace or clear the Guesty client secret when changing the client ID' });
      }
    }
    const location = await this.repository.update(id, storageInput);
    if (!location) throw notFound(id);
    // Editing a field that was filled from Guesty turns it into the user's own value.
    const edited = autoPopulateFields.filter((field: AutoPopulateField) => input[field] !== undefined);
    if (this.brands && edited.length > 0) await this.brands.markOverridden(id, edited);
    return location;
  }

  async delete(id: string, selectedOrganizationId: string): Promise<void> {
    await this.get(id, selectedOrganizationId);
    if (!(await this.repository.delete(id))) throw notFound(id);
  }

  private async assertEntityInOrganization(legalEntityId: string, organizationId: string): Promise<void> {
    await this.legalEntities.get(legalEntityId, organizationId);
  }
}

function notFound(id: string): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message: `Location #${id} not found` });
}

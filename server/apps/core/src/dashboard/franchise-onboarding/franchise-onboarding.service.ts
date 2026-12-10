import { Injectable } from '@nestjs/common';
import type { UpdateFranchiseOnboardingAgreementDto } from '@app/common';
import { FranchiseOnboardingRepository } from './franchise-onboarding.repository.js';

@Injectable()
export class FranchiseOnboardingService {
  constructor(private readonly repository: FranchiseOnboardingRepository) {}

  list(organizationId: string) {
    return this.repository.list(organizationId);
  }

  create(locationId: string, organizationId: string) {
    return this.repository.create(locationId, organizationId);
  }

  saveAgreement(id: string, organizationId: string, input: UpdateFranchiseOnboardingAgreementDto) {
    return this.repository.saveAgreement(id, organizationId, input);
  }

  saveConfiguration(id: string, organizationId: string, input: { ratesSetupId: string; guestServiceSetupId: string }) {
    return this.repository.saveConfiguration(id, organizationId, input);
  }

  complete(id: string, organizationId: string, actor: string) {
    return this.repository.complete(id, organizationId, actor);
  }

  delete(id: string, organizationId: string) {
    return this.repository.delete(id, organizationId);
  }
}

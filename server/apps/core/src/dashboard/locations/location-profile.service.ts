import { Injectable } from '@nestjs/common';
import { LocationProfileRepository } from './location-profile.repository.js';

@Injectable()
export class LocationProfileService {
  constructor(private readonly repository: LocationProfileRepository) {}

  get(locationId: string, organizationId: string, section: string): Promise<{ notes: string }> {
    return this.repository.get(locationId, organizationId, section);
  }

  save(locationId: string, organizationId: string, section: string, notes: string): Promise<{ notes: string }> {
    return this.repository.save(locationId, organizationId, section, notes);
  }
}

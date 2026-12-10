import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocationController } from './location.controller.js';
import { LocationService } from './location.service.js';
import { LocationRepository } from './location.repository.js';
import { LocationProfileService } from './location-profile.service.js';
import { LocationProfileRepository } from './location-profile.repository.js';
import { GuestyCredentialsCipher } from '../shared/guesty-credentials-cipher.js';
import { LegalEntityModule } from '../legal-entities/legal-entity.module.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { GuestyBrandModule } from '../guesty-brand/guesty-brand.module.js';

@Module({
  imports: [LegalEntityModule, RbacModule, GuestyBrandModule],
  controllers: [LocationController],
  providers: [
    LocationService,
    LocationRepository,
    LocationProfileService,
    LocationProfileRepository,
    {
      provide: GuestyCredentialsCipher,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new GuestyCredentialsCipher(config.get('GUESTY_CREDENTIALS_ENCRYPTION_KEY') ?? 'dev-guesty-credentials-key-change-me'),
    },
  ],
})
export class LocationModule {}

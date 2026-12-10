import { Module } from '@nestjs/common';
import { FranchiseOnboardingController } from './franchise-onboarding.controller.js';
import { FranchiseOnboardingService } from './franchise-onboarding.service.js';
import { FranchiseOnboardingRepository } from './franchise-onboarding.repository.js';
import { RbacModule } from '../rbac/rbac.module.js';

@Module({
  imports: [RbacModule],
  controllers: [FranchiseOnboardingController],
  providers: [FranchiseOnboardingService, FranchiseOnboardingRepository],
})
export class FranchiseOnboardingModule {}

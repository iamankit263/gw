import { SetMetadata } from '@nestjs/common';

export const SKIP_ORGANIZATION_CHECK = 'dashboard:skipOrganizationCheck';

/** Marks a dashboard route as organization-independent (e.g. listing organizations themselves, platform-wide admin screens). */
export const SkipOrganizationCheck = () => SetMetadata(SKIP_ORGANIZATION_CHECK, true);

export type DashboardAuthenticatedUser = {
  oid: string;
  tid: string;
  name?: string;
  preferredUsername?: string;
  roles: string[];
  scopes: string[];
  organizationId?: string;
};

export function normalizeRoleName(role: string): string {
  return role.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export function hasRole(roles: readonly string[] | undefined, expected: string): boolean {
  const normalizedExpected = normalizeRoleName(expected);
  return roles?.some((role) => normalizeRoleName(role) === normalizedExpected) ?? false;
}

export function hasPlatformOrganizationAccess(roles: readonly string[] | undefined): boolean {
  return hasRole(roles, 'SaaSAdmin') || hasRole(roles, 'SuperAdmin');
}

import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../utils/app-error.js';
import { IdentityProviderError, type IdentityProvider } from '../identity/identity-provider.js';
import { DASHBOARD_IDENTITY_PROVIDER } from '../auth/identity-provider.token.js';
import { DashboardAuthSessionRepository } from '../repositories/dashboard-auth-session.repository.js';
import { DashboardUserRepository, type DashboardUserChanges, type NewDashboardUser } from '../repositories/dashboard-user.repository.js';
import { DashboardLegalEntityLookupRepository, DashboardRoleRepository, type LegalEntitySummary } from '../repositories/dashboard-role.repository.js';
import type { DashboardUser } from '../entities/dashboard-user.entity.js';

/**
 * Role-based policy. Roles are rows in dash_core.roles; what each one may do is decided here by name.
 * A role not listed has no user-management access. `rank` orders roles so nobody can grant or
 * edit a role above their own.
 */
const rolePolicy: Record<string, { rank: number; manageUsers: boolean; allEntities: boolean }> = {
  user: { rank: 0, manageUsers: false, allEntities: false },
  admin: { rank: 1, manageUsers: true, allEntities: false },
  superadmin: { rank: 2, manageUsers: true, allEntities: true },
  saasadmin: { rank: 3, manageUsers: true, allEntities: true },
};

const policyFor = (roleName: string) =>
  rolePolicy[normalizeRoleName(roleName)] ?? { rank: 0, manageUsers: false, allEntities: false };

function normalizeRoleName(roleName: string): string {
  return roleName.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export function canManageUsers(roleName: string): boolean {
  return policyFor(roleName).manageUsers;
}

const MAX_USERNAME_LENGTH = 64;

export type Actor = {
  user: DashboardUser;
  role: { id: number; name: string; isActive: boolean; scopeType: 'PLATFORM' | 'ENTITY' };
  canManageUsers: boolean;
  allEntities: boolean;
  rank: number;
};

export type ManagedUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  roleId: number;
  role: string;
  legalEntityId: string | null;
  legalEntityName: string | null;
  isActive: boolean;
  cognitoId: string | null;
  preferredLanguage: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateUserInput = {
  firstName: string;
  lastName: string;
  email: string;
  roleId: number;
  legalEntityId?: string;
  preferredLanguage?: string | null;
};

export type UpdateUserInput = {
  firstName?: string;
  lastName?: string;
  roleId?: number;
  legalEntityId?: string | null;
  preferredLanguage?: string | null;
  isActive?: boolean;
};

export type UserOptions = {
  roles: { id: number; name: string; description: string | null }[];
  legalEntities: LegalEntitySummary[];
  /** True when the caller may leave a user without a legal entity. */
  canClearLegalEntity: boolean;
  /** True when an entityless user manager may assign users to any active entity. */
  canAssignAnyLegalEntity: boolean;
};

const forbidden = (message = 'You do not have permission to perform this action.') => new AppError(403, 'FORBIDDEN', message);
const notFound = () => new AppError(404, 'USER_NOT_FOUND', 'User not found.');

@Injectable()
export class UserManagementService {
  constructor(
    private readonly users: DashboardUserRepository,
    private readonly roles: DashboardRoleRepository,
    private readonly legalEntities: DashboardLegalEntityLookupRepository,
    private readonly sessions: DashboardAuthSessionRepository,
    @Inject(DASHBOARD_IDENTITY_PROVIDER) private readonly provider: IdentityProvider,
  ) {}

  /** Resolves the caller's role from the database, never from the request. */
  async resolveActor(user: DashboardUser): Promise<Actor> {
    const role = await this.roles.findById(user.roleId);
    if (!role?.isActive) throw forbidden();
    const policy = policyFor(role.name);
    return {
      user,
      role,
      canManageUsers: policy.manageUsers,
      allEntities: policy.allEntities || role.scopeType !== 'ENTITY',
      rank: policy.rank,
    };
  }

  async list(actor: Actor): Promise<ManagedUser[]> {
    this.require(actor);
    const users = actor.allEntities
      ? await this.users.listAll()
      : actor.user.legalEntityId
        ? await this.users.listByLegalEntity(actor.user.legalEntityId)
        : [];
    return this.present(users);
  }

  async get(actor: Actor, id: string): Promise<ManagedUser> {
    this.require(actor);
    const user = await this.findInScope(actor, id);
    const [view] = await this.present([user]);
    return view;
  }

  async listOptions(actor: Actor): Promise<UserOptions> {
    this.require(actor);
    const roles = (await this.roles.list()).filter((role) => role.isActive && policyFor(role.name).rank <= actor.rank);
    let legalEntities: LegalEntitySummary[] = [];
    if (this.canAssignAnyLegalEntity(actor)) {
      legalEntities = await this.legalEntities.listActive();
    } else if (actor.user.legalEntityId) {
      legalEntities = await this.legalEntities.findSummariesByIds([actor.user.legalEntityId]);
    }
    return {
      roles: roles.map(({ id, name, description }) => ({ id, name, description })),
      legalEntities,
      canClearLegalEntity: this.canManageAll(actor),
      canAssignAnyLegalEntity: this.canAssignAnyLegalEntity(actor),
    };
  }

  async create(actor: Actor, input: CreateUserInput): Promise<ManagedUser> {
    this.require(actor);

    const legalEntityId = input.legalEntityId ?? (this.canManageAll(actor) ? null : actor.user.legalEntityId);
    if (legalEntityId) {
      if (!this.canAssignAnyLegalEntity(actor)) this.assertEntityAccess(actor, legalEntityId);
      const [entity] = await this.legalEntities.findSummariesByIds([legalEntityId]);
      if (!entity) throw new AppError(400, 'LEGAL_ENTITY_NOT_FOUND', 'The legal entity does not exist.');
    } else if (!this.canManageAll(actor)) {
      throw forbidden('You can only manage users of your own legal entity.');
    }
    await this.assertAssignable(actor, input.roleId);

    const email = input.email.trim().toLowerCase();
    if (email.length > MAX_USERNAME_LENGTH) {
      throw new AppError(400, 'INVALID_EMAIL', 'The email address is too long.');
    }
    if (await this.users.findByEmail(email)) {
      throw new AppError(409, 'USER_EXISTS', 'A user with this email already exists.');
    }

    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    let cognitoSub: string;
    try {
      ({ cognitoSub } = await this.provider.adminCreateUser({ email, firstName, lastName }));
    } catch (error) {
      if (error instanceof IdentityProviderError && (error.kind === 'DELIVERY_FAILED' || error.message === 'Cognito returned no sub attribute')) {
        await this.safeDelete(email);
      }
      throw this.mapProviderError('create', error);
    }

    let created: NewDashboardUser & { id?: string };
    try {
      created = await this.users.create({
        firstName,
        lastName,
        email,
        roleId: input.roleId,
        legalEntityId,
        cognitoSub,
        preferredLanguage: input.preferredLanguage ?? null,
      });
    } catch {
      await this.safeDelete(email, cognitoSub);
      throw new AppError(500, 'USER_CREATE_FAILED', 'The user could not be created. Please try again.');
    }
    const [view] = await this.present([created as DashboardUser]);
    return view;
  }

  async update(actor: Actor, id: string, input: UpdateUserInput): Promise<ManagedUser> {
    this.require(actor);
    const target = await this.findInScope(actor, id);
    const email = target.email;

    const currentRole = await this.roles.findById(target.roleId);
    if (currentRole && policyFor(currentRole.name).rank > actor.rank) throw forbidden();

    const isSelf = actor.user.id === target.id;
    if (isSelf && (input.isActive === false || (input.roleId !== undefined && input.roleId !== target.roleId))) {
      throw new AppError(400, 'SELF_MODIFICATION', 'You cannot deactivate your own account or change your own role.');
    }
    if (input.roleId !== undefined && input.roleId !== target.roleId) {
      await this.assertAssignable(actor, input.roleId);
    }
    if (input.legalEntityId !== undefined && input.legalEntityId !== target.legalEntityId) {
      if (input.legalEntityId === null) {
        if (!this.canManageAll(actor)) throw forbidden('You can only manage users of your own legal entity.');
      } else {
        this.assertEntityAccess(actor, input.legalEntityId);
        const [entity] = await this.legalEntities.findSummariesByIds([input.legalEntityId]);
        if (!entity) throw new AppError(400, 'LEGAL_ENTITY_NOT_FOUND', 'The legal entity does not exist.');
      }
    }

    const changes: DashboardUserChanges = {};
    const assign = <K extends keyof DashboardUserChanges>(key: K, value: DashboardUserChanges[K] | undefined) => {
      if (value !== undefined && value !== target[key]) changes[key] = value;
    };
    assign('firstName', input.firstName?.trim());
    assign('lastName', input.lastName?.trim());
    assign('roleId', input.roleId);
    assign('legalEntityId', input.legalEntityId);
    assign('preferredLanguage', input.preferredLanguage);
    assign('isActive', input.isActive);

    if (Object.keys(changes).length === 0) {
      const [view] = await this.present([target]);
      return view;
    }

    const nameChanges = {
      ...(changes.firstName === undefined ? {} : { firstName: changes.firstName }),
      ...(changes.lastName === undefined ? {} : { lastName: changes.lastName }),
    };
    const undo: (() => Promise<void>)[] = [];
    try {
      if (Object.keys(nameChanges).length > 0) {
        await this.provider.adminUpdateUser(email, nameChanges);
        undo.push(() => this.provider.adminUpdateUser(email, { firstName: target.firstName, lastName: target.lastName }));
      }
      if (changes.isActive !== undefined) {
        await this.provider.adminSetEnabled(email, changes.isActive);
        undo.push(() => this.provider.adminSetEnabled(email, target.isActive));
      }
    } catch (error) {
      await this.rollback(undo);
      throw this.mapProviderError('update', error);
    }

    let updated: DashboardUser | null;
    try {
      updated = await this.users.update(target.id, changes);
    } catch {
      await this.rollback(undo);
      throw new AppError(500, 'USER_UPDATE_FAILED', 'The user could not be updated. Please try again.');
    }
    if (!updated) throw notFound();

    if (changes.isActive === false) await this.sessions.revokeAllForUser(target.id);
    const [view] = await this.present([updated]);
    return view;
  }

  private require(actor: Actor): void {
    if (!actor.canManageUsers) throw forbidden();
  }

  private canManageAll(actor: Actor): boolean {
    return actor.allEntities;
  }

  private canAssignAnyLegalEntity(actor: Actor): boolean {
    return actor.allEntities || (actor.canManageUsers && !actor.user.legalEntityId);
  }

  private assertEntityAccess(actor: Actor, legalEntityId: string): void {
    if (this.canManageAll(actor)) return;
    if (!actor.user.legalEntityId || actor.user.legalEntityId !== legalEntityId) {
      throw forbidden('You can only manage users of your own legal entity.');
    }
  }

  /** Out-of-scope users are reported as missing so their existence is not disclosed. */
  private async findInScope(actor: Actor, id: string): Promise<DashboardUser> {
    const user = await this.users.findById(id);
    if (!user) throw notFound();
    if (!this.canManageAll(actor) && (!actor.user.legalEntityId || user.legalEntityId !== actor.user.legalEntityId)) {
      throw notFound();
    }
    return user;
  }

  /** A role may only be granted if it does not outrank the grantor. */
  private async assertAssignable(actor: Actor, roleId: number): Promise<void> {
    const role = await this.roles.findById(roleId);
    if (!role || !role.isActive) throw new AppError(400, 'ROLE_NOT_FOUND', 'The selected role does not exist.');
    if (policyFor(role.name).rank > actor.rank) {
      throw forbidden('You cannot assign a role higher than your own.');
    }
  }

  private async present(users: DashboardUser[]): Promise<ManagedUser[]> {
    const roles = new Map((await this.roles.list()).map((role) => [role.id, role.name]));
    const entityIds = [...new Set(users.map((user) => user.legalEntityId).filter((id): id is string => !!id))];
    const entities = new Map((await this.legalEntities.findSummariesByIds(entityIds)).map((entity) => [entity.id, entity.name]));
    return users.map((user) => ({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      roleId: user.roleId,
      role: roles.get(user.roleId) ?? 'Unknown',
      legalEntityId: user.legalEntityId,
      legalEntityName: user.legalEntityId ? entities.get(user.legalEntityId) ?? null : null,
      isActive: user.isActive,
      cognitoId: user.cognitoSub,
      preferredLanguage: user.preferredLanguage,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }));
  }

  private async safeDelete(email: string, _cognitoSub?: string): Promise<void> {
    try {
      await this.provider.adminDeleteUser(email);
    } catch {
      // The orphan must be removed by hand if this also fails.
    }
  }

  private async rollback(undo: (() => Promise<void>)[]): Promise<void> {
    for (const step of undo.reverse()) {
      try {
        await step();
      } catch {
        // Best effort; the original error is what gets surfaced to the caller.
      }
    }
  }

  private mapProviderError(action: 'create' | 'update', error: unknown): AppError {
    if (error instanceof AppError) return error;
    const kind = error instanceof IdentityProviderError ? error.kind : 'UNAVAILABLE';
    switch (kind) {
      case 'USER_EXISTS':
        return new AppError(409, 'USER_EXISTS', 'A user with this email already exists.');
      case 'INVALID_PARAMETER':
        return new AppError(400, 'INVALID_EMAIL', 'The email address or name was rejected by the identity provider.');
      case 'DELIVERY_FAILED':
        return new AppError(502, 'INVITATION_DELIVERY_FAILED', 'The invitation email could not be delivered. The user was not created.');
      case 'USER_NOT_FOUND':
        return new AppError(409, 'USER_NOT_IN_IDENTITY_PROVIDER', 'This user does not exist in the identity provider.');
      case 'LIMIT_EXCEEDED':
        return new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests. Please try again later.');
      case 'ACCESS_DENIED':
        return new AppError(
          502,
          'COGNITO_ACCESS_DENIED',
          action === 'create'
            ? 'Amazon Cognito denied user creation. Ask an administrator to grant the auth service cognito-idp:AdminCreateUser access to the configured user pool.'
            : 'Amazon Cognito denied this user update. Ask an administrator to check the auth service permissions for the configured user pool.',
        );
      case 'AWS_CREDENTIALS_INVALID':
        return new AppError(502, 'AWS_CREDENTIALS_INVALID', 'The auth service has missing or invalid AWS credentials. Ask an administrator to check its AWS credential configuration.');
      case 'USER_POOL_NOT_FOUND':
        return new AppError(502, 'COGNITO_USER_POOL_NOT_FOUND', 'The configured Amazon Cognito user pool could not be found. Check the user pool ID and AWS region in the auth service configuration.');
      case 'MISCONFIGURED':
        return new AppError(502, 'AUTH_PROVIDER_MISCONFIGURED', 'Amazon Cognito could not complete this operation because of a configuration issue. Ask an administrator to check the user pool configuration.');
      default:
        return new AppError(502, action === 'create' ? 'USER_CREATE_FAILED' : 'USER_UPDATE_FAILED', 'The identity provider is temporarily unavailable. Please try again.');
    }
  }
}

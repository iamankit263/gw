import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { AppError } from '../utils/app-error.js';

export type AuthenticatedUser = {
  oid: string;
  tid: string;
  name?: string;
  preferredUsername?: string;
  roles: string[];
  scopes: string[];
};

export type TokenAuthConfig = {
  tenantId: string;
  clientId: string;
  audience: string;
  requiredScope: string;
  allowedRoles: string[];
};

/** Validates Azure AD (Entra ID) bearer tokens, for programmatic API clients that skip the cookie session. */
export class TokenValidator {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(private readonly config: TokenAuthConfig) {
    this.jwks = createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${config.tenantId}/discovery/v2.0/keys`));
  }

  async validate(token: string): Promise<AuthenticatedUser> {
    const issuers = [
      `https://login.microsoftonline.com/${this.config.tenantId}/v2.0`,
      `https://sts.windows.net/${this.config.tenantId}/`,
    ];

    let payload: JWTPayload;
    try {
      const verified = await jwtVerify(token, this.jwks, {
        issuer: issuers,
        audience: [this.config.audience, this.config.clientId],
        clockTolerance: 60,
      });
      payload = verified.payload;
    } catch {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const tenantId = readString(payload.tid);
    if (tenantId !== this.config.tenantId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const objectId = readString(payload.oid) ?? readString(payload.sub);
    if (!objectId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const roles = readStringArray(payload.roles);
    const scopes = readString(payload.scp)?.split(' ').filter(Boolean) ?? [];

    if (this.config.requiredScope && !scopes.includes(this.config.requiredScope)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource');
    }

    if (this.config.allowedRoles.length > 0 && !this.config.allowedRoles.some((role) => roles.includes(role))) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource');
    }

    return {
      oid: objectId,
      tid: tenantId,
      name: readString(payload.name),
      preferredUsername: readString(payload.preferred_username),
      roles,
      scopes,
    };
  }
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  return typeof value === 'string' && value.length > 0 ? [value] : [];
}

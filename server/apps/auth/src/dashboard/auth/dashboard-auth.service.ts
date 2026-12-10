import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../utils/app-error.js';
import { IdentityProviderError, type IdentityProvider, type ProviderTokens } from '../identity/identity-provider.js';
import { DASHBOARD_IDENTITY_PROVIDER } from './identity-provider.token.js';
import { TokenCipher } from './token-cipher.js';
import { DashboardAuthSessionRepository, type DashboardAuthSession } from '../repositories/dashboard-auth-session.repository.js';
import { DashboardUserRepository } from '../repositories/dashboard-user.repository.js';
import type { DashboardUser } from '../entities/dashboard-user.entity.js';

export type SsoStart = { redirectUrl: string; stateCookie: string };

const REFRESH_SKEW_MS = 60_000;
export const SSO_STATE_TTL_MS = 10 * 60 * 1000;

const unauthorized = () => new AppError(401, 'UNAUTHORIZED', 'Authentication is required');

@Injectable()
export class DashboardAuthService {
  private readonly cipher: TokenCipher;
  private readonly secret: string;
  private readonly sessionTtlSeconds: number;
  private readonly publicUrl: string;
  private readonly now: () => number = Date.now;
  private readonly refreshing = new Map<string, Promise<DashboardAuthSession>>();

  constructor(
    @Inject(DASHBOARD_IDENTITY_PROVIDER) private readonly provider: IdentityProvider,
    private readonly users: DashboardUserRepository,
    private readonly sessions: DashboardAuthSessionRepository,
    private readonly config: ConfigService,
  ) {
    this.secret = this.config.get<string>('DASHBOARD_SESSION_SECRET') ?? '';
    this.cipher = new TokenCipher(this.secret);
    this.sessionTtlSeconds = Math.round(Number(this.config.get('DASHBOARD_SESSION_TTL_HOURS') ?? 8) * 3600);
    this.publicUrl = String(this.config.get('DASHBOARD_PUBLIC_URL') ?? 'http://localhost:3000').replace(/\/$/, '');
  }

  get redirectUri(): string {
    return `${this.publicUrl}/api/auth/sso/callback`;
  }

  async login(username: string, password: string): Promise<{ token: string; user: DashboardUser }> {
    let tokens: ProviderTokens;
    try {
      tokens = await this.provider.signIn(username, password);
    } catch (error) {
      throw this.mapError(error);
    }
    return this.startSession(tokens);
  }

  async completeNewPassword(
    username: string,
    temporaryPassword: string,
    newPassword: string,
  ): Promise<{ token: string; user: DashboardUser }> {
    let tokens: ProviderTokens;
    try {
      const profile = await this.users.findByEmail(username);
      const attributes: Record<string, string> = {};
      if (profile?.isActive) {
        attributes.given_name = profile.firstName || username;
        attributes.family_name = profile.lastName || profile.firstName || username;
        attributes.name = `${profile.firstName} ${profile.lastName}`.trim() || username;
      }
      tokens = await this.provider.completeNewPassword(username, temporaryPassword, newPassword, attributes);
    } catch (error) {
      throw this.mapError(error);
    }
    return this.startSession(tokens);
  }

  async signUp(email: string, password: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user?.isActive) return;
    try {
      await this.provider.signUp(email, password, `${user.firstName} ${user.lastName}`.trim());
    } catch (error) {
      if (error instanceof IdentityProviderError && error.kind === 'USER_EXISTS') return;
      throw this.mapError(error);
    }
  }

  async verifyEmail(email: string, code: string): Promise<void> {
    await this.run(() => this.provider.confirmSignUp(email, code));
  }

  async resendVerification(email: string): Promise<void> {
    await this.runQuiet(() => this.provider.resendConfirmationCode(email));
  }

  async forgotPassword(email: string): Promise<void> {
    await this.runQuiet(() => this.provider.forgotPassword(email));
  }

  async resetPassword(email: string, code: string, newPassword: string): Promise<void> {
    await this.run(() => this.provider.confirmForgotPassword(email, code, newPassword));
    const user = await this.users.findByEmail(email);
    if (user) await this.sessions.revokeAllForUser(user.id);
  }

  /** Returns the active user for a session token, refreshing provider tokens when they are about to expire. */
  async validate(token: string): Promise<DashboardUser> {
    const session = await this.sessions.findActiveByTokenHash(hashToken(token));
    if (!session) throw unauthorized();

    const user = await this.users.findById(session.userId);
    if (!user?.isActive) {
      await this.sessions.revoke(session.id);
      throw unauthorized();
    }

    if (session.accessExpiresAt.getTime() - this.now() <= REFRESH_SKEW_MS) {
      await this.refreshSession(session);
    }
    return user;
  }

  async refresh(token: string): Promise<DashboardUser> {
    const session = await this.sessions.findActiveByTokenHash(hashToken(token));
    if (!session) throw unauthorized();
    const user = await this.users.findById(session.userId);
    if (!user?.isActive) {
      await this.sessions.revoke(session.id);
      throw unauthorized();
    }
    await this.refreshSession(session);
    return user;
  }

  async logout(token: string): Promise<void> {
    const session = await this.sessions.findActiveByTokenHash(hashToken(token));
    if (!session) return;
    try {
      await this.provider.revoke(this.cipher.decrypt(session.refreshTokenEnc));
    } catch {
      // Local revocation below is what protects the app; provider revocation is best effort.
    }
    await this.sessions.revoke(session.id);
  }

  startSso(): SsoStart {
    const state = randomBytes(24).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const redirectUrl = this.provider.ssoAuthorizeUrl({
      state,
      codeChallenge: createHash('sha256').update(verifier).digest('base64url'),
      redirectUri: this.redirectUri,
    });
    const payload = Buffer.from(JSON.stringify({ state, verifier, exp: this.now() + SSO_STATE_TTL_MS })).toString('base64url');
    return { redirectUrl, stateCookie: `${payload}.${this.sign(payload)}` };
  }

  async completeSso(code: string, state: string, stateCookie: string | null): Promise<{ token: string; user: DashboardUser }> {
    const stored = this.readStateCookie(stateCookie);
    if (!stored || !safeEqual(stored.state, state)) {
      throw new AppError(400, 'SSO_STATE_INVALID', 'Sign-in could not be completed. Please try again.');
    }
    let tokens: ProviderTokens;
    try {
      tokens = await this.provider.exchangeAuthorizationCode(code, stored.verifier, this.redirectUri);
    } catch (error) {
      throw this.mapError(error);
    }
    return this.startSession(tokens);
  }

  private async startSession(tokens: ProviderTokens): Promise<{ token: string; user: DashboardUser }> {
    const claims = await this.provider.verifyIdToken(tokens.idToken).catch((error) => {
      throw this.mapError(error);
    });
    const revokeIssued = async () => {
      if (tokens.refreshToken) await this.provider.revoke(tokens.refreshToken).catch(() => undefined);
    };

    if (!claims.emailVerified || !claims.email) {
      await revokeIssued();
      throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address before signing in.');
    }
    const linkedUser = await this.users.findByCognitoSub(claims.sub);
    const emailUser = await this.users.findByEmail(claims.email);
    if (linkedUser && emailUser && linkedUser.id !== emailUser.id) {
      await revokeIssued();
      throw new AppError(403, 'ACCOUNT_NOT_AUTHORIZED', 'This account is not authorized to use the dashboard.');
    }
    const user = linkedUser ?? emailUser;
    if (!user) {
      await revokeIssued();
      throw new AppError(403, 'ACCOUNT_NOT_AUTHORIZED', 'This account is not authorized to use the dashboard.');
    }
    if (!user.isActive) {
      await revokeIssued();
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }
    if (user.cognitoSub !== claims.sub) {
      await this.users.linkCognitoSub(user.id, claims.sub);
    }
    if (!tokens.refreshToken) {
      throw new AppError(502, 'AUTH_PROVIDER_ERROR', 'Authentication is temporarily unavailable.');
    }

    const token = randomBytes(32).toString('base64url');
    await this.sessions.create({
      userId: user.id,
      tokenHash: hashToken(token),
      cognitoUsername: claims.username,
      refreshTokenEnc: this.cipher.encrypt(tokens.refreshToken),
      accessExpiresAt: new Date(this.now() + tokens.expiresIn * 1000),
      expiresAt: new Date(this.now() + this.sessionTtlSeconds * 1000),
    });
    return { token, user };
  }

  private refreshSession(session: DashboardAuthSession): Promise<DashboardAuthSession> {
    const inFlight = this.refreshing.get(session.id);
    if (inFlight) return inFlight;
    const task = this.doRefresh(session).finally(() => this.refreshing.delete(session.id));
    this.refreshing.set(session.id, task);
    return task;
  }

  private async doRefresh(session: DashboardAuthSession): Promise<DashboardAuthSession> {
    try {
      const tokens = await this.provider.refresh(this.cipher.decrypt(session.refreshTokenEnc), session.cognitoUsername);
      const accessExpiresAt = new Date(this.now() + tokens.expiresIn * 1000);
      await this.sessions.updateTokens(session.id, {
        accessExpiresAt,
        refreshTokenEnc: tokens.refreshToken ? this.cipher.encrypt(tokens.refreshToken) : undefined,
      });
      return { ...session, accessExpiresAt };
    } catch (error) {
      if (error instanceof IdentityProviderError && error.kind === 'UNAVAILABLE') {
        throw new AppError(503, 'AUTH_PROVIDER_UNAVAILABLE', 'Authentication is temporarily unavailable.');
      }
      await this.sessions.revoke(session.id);
      throw unauthorized();
    }
  }

  private async run(operation: () => Promise<void>): Promise<void> {
    try {
      await operation();
    } catch (error) {
      throw this.mapError(error);
    }
  }

  /** For flows that must not reveal whether an account exists. */
  private async runQuiet(operation: () => Promise<void>): Promise<void> {
    try {
      await this.run(operation);
    } catch (error) {
      if (error instanceof AppError && (error.statusCode === 429 || error.statusCode >= 500)) throw error;
    }
  }

  private mapError(error: unknown): AppError {
    if (error instanceof AppError) return error;
    if (!(error instanceof IdentityProviderError)) {
      return new AppError(502, 'AUTH_PROVIDER_ERROR', 'Authentication is temporarily unavailable.');
    }
    switch (error.kind) {
      case 'INVALID_CREDENTIALS':
      case 'USER_NOT_FOUND':
        return new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      case 'USER_NOT_CONFIRMED':
        return new AppError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address before signing in.');
      case 'NEW_PASSWORD_REQUIRED':
        return new AppError(403, 'NEW_PASSWORD_REQUIRED', 'Your temporary password must be replaced. Choose a new password to continue.');
      case 'PASSWORD_RESET_REQUIRED':
        return new AppError(403, 'PASSWORD_RESET_REQUIRED', 'Your password must be reset. Use "Forgot password" to set a new one.');
      case 'UNSUPPORTED_CHALLENGE':
        return new AppError(403, 'UNSUPPORTED_CHALLENGE', 'This account requires an additional sign-in step that is not supported. Contact your administrator.');
      case 'INVALID_CODE':
        return new AppError(400, 'INVALID_CODE', 'The verification code is incorrect.');
      case 'CODE_EXPIRED':
        return new AppError(400, 'CODE_EXPIRED', 'The verification code has expired. Request a new one.');
      case 'INVALID_PASSWORD':
        return new AppError(400, 'INVALID_PASSWORD', 'Password must be at least 12 characters and include upper and lower case letters, a number and a symbol.');
      case 'MISCONFIGURED':
        return new AppError(502, 'AUTH_PROVIDER_MISCONFIGURED', 'Authentication is not configured correctly. Contact your administrator.');
      case 'LIMIT_EXCEEDED':
        return new AppError(429, 'TOO_MANY_REQUESTS', 'Too many attempts. Please try again later.');
      case 'TOKEN_REJECTED':
        return new AppError(401, 'UNAUTHORIZED', 'Sign-in could not be completed.');
      default:
        return new AppError(502, 'AUTH_PROVIDER_ERROR', 'Authentication is temporarily unavailable.');
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(`sso:${payload}`).digest('base64url');
  }

  private readStateCookie(value: string | null): { state: string; verifier: string } | null {
    if (!value) return null;
    const [payload, signature] = value.split('.');
    if (!payload || !signature || !safeEqual(signature, this.sign(payload))) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        state?: string;
        verifier?: string;
        exp?: number;
      };
      if (!parsed.state || !parsed.verifier || !parsed.exp || parsed.exp < this.now()) return null;
      return { state: parsed.state, verifier: parsed.verifier };
    } catch {
      return null;
    }
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

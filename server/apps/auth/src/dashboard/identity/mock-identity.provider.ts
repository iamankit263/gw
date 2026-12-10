import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import {
  IdentityProviderError,
  type AdminCreatedUser,
  type IdentityClaims,
  type IdentityProvider,
  type ProviderTokens,
} from './identity-provider.js';

type MockUser = {
  sub: string;
  email: string;
  password: string;
  name: string;
  confirmed: boolean;
  mustChangePassword?: boolean;
  disabled?: boolean;
  givenName?: string;
  familyName?: string;
};

type PendingCode = { code: string; expiresAt: number };

const ACCESS_TTL_SECONDS = 3600;
const CODE_TTL_MS = 15 * 60 * 1000;
const passwordPolicy = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/;

/** In-memory stand-in for Cognito. For local development and tests only. */
export class MockIdentityProvider implements IdentityProvider {
  private readonly users = new Map<string, MockUser>();
  private readonly refreshTokens = new Map<string, string>();
  private readonly confirmCodes = new Map<string, PendingCode>();
  private readonly resetCodes = new Map<string, PendingCode>();
  private readonly authCodes = new Map<string, string>();
  private readonly key: Uint8Array;

  /** Codes that would have been emailed; exposed for tests and local development. */
  readonly outbox: { to: string; kind: 'verify' | 'reset' | 'invite'; code: string }[] = [];

  constructor(
    secret: string,
    private readonly log: (message: string) => void = () => undefined,
    private readonly ssoEmail?: string,
  ) {
    this.key = new TextEncoder().encode(`mock-idp:${secret}`);
  }

  seedUser(email: string, password: string, name = email, mustChangePassword = false): void {
    this.users.set(normalize(email), {
      sub: randomUUID(),
      email: normalize(email),
      password,
      name,
      confirmed: true,
      mustChangePassword,
    });
  }

  async adminCreateUser(input: { email: string; firstName: string; lastName: string }): Promise<AdminCreatedUser> {
    const id = normalize(input.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(id)) throw new IdentityProviderError('INVALID_PARAMETER');
    if (this.users.has(id)) throw new IdentityProviderError('USER_EXISTS');
    const temporaryPassword = `Tmp!${randomBytes(9).toString('base64url')}1a`;
    const sub = randomUUID();
    this.users.set(id, {
      sub,
      email: id,
      password: temporaryPassword,
      name: `${input.firstName} ${input.lastName}`,
      givenName: input.firstName,
      familyName: input.lastName,
      confirmed: true,
      mustChangePassword: true,
    });
    this.outbox.push({ to: id, kind: 'invite', code: temporaryPassword });
    this.log(`[mock-idp] temporary password for ${id}: ${temporaryPassword}`);
    return { cognitoSub: sub };
  }

  async adminDeleteUser(email: string): Promise<void> {
    this.users.delete(normalize(email));
  }

  async adminUpdateUser(email: string, attributes: { firstName?: string; lastName?: string }): Promise<void> {
    const user = this.users.get(normalize(email));
    if (!user) throw new IdentityProviderError('USER_NOT_FOUND');
    if (attributes.firstName !== undefined) user.givenName = attributes.firstName;
    if (attributes.lastName !== undefined) user.familyName = attributes.lastName;
  }

  async adminSetEnabled(email: string, enabled: boolean): Promise<void> {
    const user = this.users.get(normalize(email));
    if (!user) throw new IdentityProviderError('USER_NOT_FOUND');
    user.disabled = !enabled;
  }

  /** Test helper: whether the mock pool currently holds the user. */
  hasUser(email: string): boolean {
    return this.users.has(normalize(email));
  }

  isDisabled(email: string): boolean {
    return this.users.get(normalize(email))?.disabled === true;
  }

  async signIn(username: string, password: string): Promise<ProviderTokens> {
    const user = this.users.get(normalize(username));
    if (!user || user.password !== password || user.disabled) {
      throw new IdentityProviderError('INVALID_CREDENTIALS');
    }
    if (!user.confirmed) throw new IdentityProviderError('USER_NOT_CONFIRMED');
    if (user.mustChangePassword) throw new IdentityProviderError('NEW_PASSWORD_REQUIRED');
    return this.issue(user);
  }

  async completeNewPassword(username: string, temporaryPassword: string, newPassword: string): Promise<ProviderTokens> {
    const user = this.users.get(normalize(username));
    if (!user || user.password !== temporaryPassword || !user.mustChangePassword) {
      throw new IdentityProviderError('INVALID_CREDENTIALS');
    }
    if (!passwordPolicy.test(newPassword)) throw new IdentityProviderError('INVALID_PASSWORD');
    user.password = newPassword;
    user.mustChangePassword = false;
    return this.issue(user);
  }

  async signUp(email: string, password: string, name: string): Promise<void> {
    const id = normalize(email);
    if (this.users.has(id)) throw new IdentityProviderError('USER_EXISTS');
    if (!passwordPolicy.test(password)) throw new IdentityProviderError('INVALID_PASSWORD');
    this.users.set(id, { sub: randomUUID(), email: id, password, name, confirmed: false });
    this.sendCode(this.confirmCodes, id, 'verify');
  }

  async confirmSignUp(email: string, code: string): Promise<void> {
    const id = normalize(email);
    const user = this.users.get(id);
    if (!user) throw new IdentityProviderError('USER_NOT_FOUND');
    this.checkCode(this.confirmCodes, id, code);
    user.confirmed = true;
  }

  async resendConfirmationCode(email: string): Promise<void> {
    const id = normalize(email);
    const user = this.users.get(id);
    if (!user) throw new IdentityProviderError('USER_NOT_FOUND');
    if (user.confirmed) return;
    this.sendCode(this.confirmCodes, id, 'verify');
  }

  async forgotPassword(email: string): Promise<void> {
    const id = normalize(email);
    if (!this.users.get(id)?.confirmed) throw new IdentityProviderError('USER_NOT_FOUND');
    this.sendCode(this.resetCodes, id, 'reset');
  }

  async confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
    const id = normalize(email);
    const user = this.users.get(id);
    if (!user) throw new IdentityProviderError('USER_NOT_FOUND');
    if (!passwordPolicy.test(newPassword)) throw new IdentityProviderError('INVALID_PASSWORD');
    this.checkCode(this.resetCodes, id, code);
    user.password = newPassword;
  }

  async refresh(refreshToken: string): Promise<ProviderTokens> {
    const email = this.refreshTokens.get(refreshToken);
    const user = email ? this.users.get(email) : undefined;
    if (!user) throw new IdentityProviderError('INVALID_CREDENTIALS');
    return { ...(await this.issue(user)), refreshToken: undefined };
  }

  async revoke(refreshToken: string): Promise<void> {
    this.refreshTokens.delete(refreshToken);
  }

  async verifyIdToken(idToken: string): Promise<IdentityClaims> {
    try {
      const { payload } = await jwtVerify(idToken, this.key, { issuer: 'mock-idp' });
      return {
        sub: String(payload.sub),
        username: String(payload.email),
        email: String(payload.email),
        emailVerified: true,
        name: typeof payload.name === 'string' ? payload.name : undefined,
      };
    } catch {
      throw new IdentityProviderError('TOKEN_REJECTED');
    }
  }

  ssoAuthorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string {
    const email = normalize(this.ssoEmail ?? '');
    const user = this.users.get(email);
    const code = user ? `mock-${randomBytes(16).toString('hex')}` : 'mock-unknown';
    if (user) this.authCodes.set(`${code}:${input.codeChallenge}`, email);
    const url = new URL(input.redirectUri);
    url.search = new URLSearchParams({ code, state: input.state }).toString();
    return url.toString();
  }

  async exchangeAuthorizationCode(code: string, codeVerifier: string): Promise<ProviderTokens> {
    const challenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const email = this.authCodes.get(`${code}:${challenge}`);
    this.authCodes.delete(`${code}:${challenge}`);
    const user = email ? this.users.get(email) : undefined;
    if (!user) throw new IdentityProviderError('TOKEN_REJECTED');
    return this.issue(user);
  }

  private async issue(user: MockUser): Promise<ProviderTokens> {
    const idToken = await new SignJWT({ email: user.email, name: user.name })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.sub)
      .setIssuer('mock-idp')
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
      .sign(this.key);
    const refreshToken = randomBytes(32).toString('base64url');
    this.refreshTokens.set(refreshToken, user.email);
    return {
      idToken,
      accessToken: randomBytes(16).toString('base64url'),
      refreshToken,
      expiresIn: ACCESS_TTL_SECONDS,
    };
  }

  private sendCode(store: Map<string, PendingCode>, email: string, kind: 'verify' | 'reset'): void {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    store.set(email, { code, expiresAt: Date.now() + CODE_TTL_MS });
    this.outbox.push({ to: email, kind, code });
    this.log(`[mock-idp] ${kind} code for ${email}: ${code}`);
  }

  private checkCode(store: Map<string, PendingCode>, email: string, code: string): void {
    const pending = store.get(email);
    if (!pending || pending.code !== code) throw new IdentityProviderError('INVALID_CODE');
    if (pending.expiresAt < Date.now()) throw new IdentityProviderError('CODE_EXPIRED');
    store.delete(email);
  }
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

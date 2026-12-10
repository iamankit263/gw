import { createHmac } from 'node:crypto';
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  RespondToAuthChallengeCommand,
  RevokeTokenCommand,
  SignUpCommand,
  type AuthenticationResultType,
} from '@aws-sdk/client-cognito-identity-provider';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import {
  IdentityProviderError,
  type AdminCreatedUser,
  type IdentityClaims,
  type IdentityProvider,
  type ProviderTokens,
} from './identity-provider.js';

export type CognitoConfig = {
  region: string;
  userPoolId: string;
  clientId: string;
  clientSecret?: string;
  domain: string;
  ssoIdentityProvider: string;
};

const errorKinds: Record<string, IdentityProviderError['kind']> = {
  NotAuthorizedException: 'INVALID_CREDENTIALS',
  UserNotFoundException: 'USER_NOT_FOUND',
  UserNotConfirmedException: 'USER_NOT_CONFIRMED',
  CodeMismatchException: 'INVALID_CODE',
  ExpiredCodeException: 'CODE_EXPIRED',
  InvalidPasswordException: 'INVALID_PASSWORD',
  UsernameExistsException: 'USER_EXISTS',
  LimitExceededException: 'LIMIT_EXCEEDED',
  TooManyRequestsException: 'LIMIT_EXCEEDED',
  TooManyFailedAttemptsException: 'LIMIT_EXCEEDED',
  PasswordResetRequiredException: 'PASSWORD_RESET_REQUIRED',
  InvalidParameterException: 'INVALID_PARAMETER',
  CodeDeliveryFailureException: 'DELIVERY_FAILED',
  AccessDeniedException: 'ACCESS_DENIED',
  CredentialsProviderError: 'AWS_CREDENTIALS_INVALID',
  UnrecognizedClientException: 'AWS_CREDENTIALS_INVALID',
  ResourceNotFoundException: 'USER_POOL_NOT_FOUND',
};

export class CognitoIdentityProvider implements IdentityProvider {
  private readonly client: CognitoIdentityProviderClient;
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly config: CognitoConfig,
    private readonly logger?: { warn(fields: Record<string, unknown>, message: string): void },
  ) {
    this.client = new CognitoIdentityProviderClient({ region: config.region });
    this.issuer = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  async signIn(username: string, password: string): Promise<ProviderTokens> {
    const result = await this.send(() =>
      this.client.send(
        new InitiateAuthCommand({
          AuthFlow: 'USER_PASSWORD_AUTH',
          ClientId: this.config.clientId,
          AuthParameters: {
            USERNAME: username,
            PASSWORD: password,
            ...this.secretHash(username),
          },
        }),
      ),
    );
    if (result.ChallengeName) {
      throw new IdentityProviderError(
        result.ChallengeName === 'NEW_PASSWORD_REQUIRED' ? 'NEW_PASSWORD_REQUIRED' : 'UNSUPPORTED_CHALLENGE',
      );
    }
    return toTokens(result.AuthenticationResult);
  }

  async completeNewPassword(
    username: string,
    temporaryPassword: string,
    newPassword: string,
    attributes: Record<string, string> = {},
  ): Promise<ProviderTokens> {
    const initial = await this.send(() =>
      this.client.send(
        new InitiateAuthCommand({
          AuthFlow: 'USER_PASSWORD_AUTH',
          ClientId: this.config.clientId,
          AuthParameters: {
            USERNAME: username,
            PASSWORD: temporaryPassword,
            ...this.secretHash(username),
          },
        }),
      ),
    );
    if (initial.ChallengeName !== 'NEW_PASSWORD_REQUIRED' || !initial.Session) {
      throw new IdentityProviderError(initial.ChallengeName ? 'UNSUPPORTED_CHALLENGE' : 'INVALID_CREDENTIALS');
    }
    const challengeUsername = initial.ChallengeParameters?.USER_ID_FOR_SRP ?? username;
    const required = parseJsonList(initial.ChallengeParameters?.requiredAttributes);
    const existing = parseJsonRecord(initial.ChallengeParameters?.userAttributes);
    const attributeResponses: Record<string, string> = {};
    for (const key of required) {
      const name = key.replace(/^userAttributes\./, '');
      const value = attributes[name] || existing[name];
      if (!value) throw new IdentityProviderError('MISCONFIGURED', `Missing required attribute ${name}`);
      attributeResponses[key] = value;
    }
    const result = await this.send(() =>
      this.client.send(
        new RespondToAuthChallengeCommand({
          ClientId: this.config.clientId,
          ChallengeName: 'NEW_PASSWORD_REQUIRED',
          Session: initial.Session,
          ChallengeResponses: {
            USERNAME: challengeUsername,
            NEW_PASSWORD: newPassword,
            ...attributeResponses,
            ...this.secretHash(challengeUsername),
          },
        }),
      ),
    );
    if (result.ChallengeName) throw new IdentityProviderError('UNSUPPORTED_CHALLENGE');
    return toTokens(result.AuthenticationResult);
  }

  async adminCreateUser(input: { email: string; firstName: string; lastName: string }): Promise<AdminCreatedUser> {
    const result = await this.send(() =>
      this.client.send(
        new AdminCreateUserCommand({
          UserPoolId: this.config.userPoolId,
          Username: input.email,
          DesiredDeliveryMediums: ['EMAIL'],
          UserAttributes: [
            { Name: 'email', Value: input.email },
            { Name: 'email_verified', Value: 'true' },
            { Name: 'given_name', Value: input.firstName },
            { Name: 'family_name', Value: input.lastName },
            { Name: 'name', Value: `${input.firstName} ${input.lastName}`.trim() },
          ],
        }),
      ),
    );
    const cognitoSub = result.User?.Attributes?.find((attribute) => attribute.Name === 'sub')?.Value;
    if (!cognitoSub) throw new IdentityProviderError('UNAVAILABLE', 'Cognito returned no sub attribute');
    return { cognitoSub };
  }

  async adminDeleteUser(email: string): Promise<void> {
    try {
      await this.send(() =>
        this.client.send(new AdminDeleteUserCommand({ UserPoolId: this.config.userPoolId, Username: email })),
      );
    } catch (error) {
      if (error instanceof IdentityProviderError && error.kind === 'USER_NOT_FOUND') return;
      throw error;
    }
  }

  async adminUpdateUser(email: string, attributes: { firstName?: string; lastName?: string }): Promise<void> {
    const UserAttributes = [
      ...(attributes.firstName === undefined ? [] : [{ Name: 'given_name', Value: attributes.firstName }]),
      ...(attributes.lastName === undefined ? [] : [{ Name: 'family_name', Value: attributes.lastName }]),
    ];
    if (UserAttributes.length === 0) return;
    await this.send(() =>
      this.client.send(
        new AdminUpdateUserAttributesCommand({
          UserPoolId: this.config.userPoolId,
          Username: email,
          UserAttributes,
        }),
      ),
    );
  }

  async adminSetEnabled(email: string, enabled: boolean): Promise<void> {
    const input = { UserPoolId: this.config.userPoolId, Username: email };
    await this.send(() => this.client.send(enabled ? new AdminEnableUserCommand(input) : new AdminDisableUserCommand(input)));
  }

  async signUp(email: string, password: string, name: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new SignUpCommand({
          ClientId: this.config.clientId,
          Username: email,
          Password: password,
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'name', Value: name },
          ],
          ...this.secretHashField(email),
        }),
      ),
    );
  }

  async confirmSignUp(email: string, code: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new ConfirmSignUpCommand({
          ClientId: this.config.clientId,
          Username: email,
          ConfirmationCode: code,
          ...this.secretHashField(email),
        }),
      ),
    );
  }

  async resendConfirmationCode(email: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new ResendConfirmationCodeCommand({
          ClientId: this.config.clientId,
          Username: email,
          ...this.secretHashField(email),
        }),
      ),
    );
  }

  async forgotPassword(email: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new ForgotPasswordCommand({
          ClientId: this.config.clientId,
          Username: email,
          ...this.secretHashField(email),
        }),
      ),
    );
  }

  async confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new ConfirmForgotPasswordCommand({
          ClientId: this.config.clientId,
          Username: email,
          ConfirmationCode: code,
          Password: newPassword,
          ...this.secretHashField(email),
        }),
      ),
    );
  }

  async refresh(refreshToken: string, username: string): Promise<ProviderTokens> {
    const result = await this.send(() =>
      this.client.send(
        new InitiateAuthCommand({
          AuthFlow: 'REFRESH_TOKEN_AUTH',
          ClientId: this.config.clientId,
          AuthParameters: { REFRESH_TOKEN: refreshToken, ...this.secretHash(username) },
        }),
      ),
    );
    return { ...toTokens(result.AuthenticationResult), refreshToken: undefined };
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new RevokeTokenCommand({
          ClientId: this.config.clientId,
          ClientSecret: this.config.clientSecret,
          Token: refreshToken,
        }),
      ),
    );
  }

  async verifyIdToken(idToken: string): Promise<IdentityClaims> {
    try {
      const { payload } = await jwtVerify(idToken, this.jwks, {
        issuer: this.issuer,
        audience: this.config.clientId,
      });
      if (payload.token_use !== 'id' || typeof payload.sub !== 'string') {
        throw new Error('Unexpected token');
      }
      const email = typeof payload.email === 'string' ? payload.email : '';
      return {
        sub: payload.sub,
        username: typeof payload['cognito:username'] === 'string' ? payload['cognito:username'] : payload.sub,
        email,
        emailVerified: payload.email_verified === true || payload.email_verified === 'true',
        name: typeof payload.name === 'string' ? payload.name : undefined,
      };
    } catch {
      throw new IdentityProviderError('TOKEN_REJECTED');
    }
  }

  ssoAuthorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string {
    const url = new URL(`${this.config.domain}/oauth2/authorize`);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: input.redirectUri,
      scope: 'openid email profile',
      state: input.state,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
      identity_provider: this.config.ssoIdentityProvider,
    }).toString();
    return url.toString();
  }

  async exchangeAuthorizationCode(code: string, codeVerifier: string, redirectUri: string): Promise<ProviderTokens> {
    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (this.config.clientSecret) {
      headers.Authorization = `Basic ${Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64')}`;
    }
    let response: Response;
    try {
      response = await fetch(`${this.config.domain}/oauth2/token`, {
        method: 'POST',
        headers,
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: this.config.clientId,
          code,
          code_verifier: codeVerifier,
          redirect_uri: redirectUri,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new IdentityProviderError('UNAVAILABLE');
    }
    const body = (await response.json().catch(() => null)) as {
      id_token?: string;
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    } | null;
    if (!response.ok || !body?.id_token || !body.access_token) {
      throw new IdentityProviderError(response.status >= 500 ? 'UNAVAILABLE' : 'TOKEN_REJECTED');
    }
    return {
      idToken: body.id_token,
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      expiresIn: body.expires_in ?? 3600,
    };
  }

  private secretHash(username: string): { SECRET_HASH?: string } {
    if (!this.config.clientSecret) return {};
    return {
      SECRET_HASH: createHmac('sha256', this.config.clientSecret).update(username + this.config.clientId).digest('base64'),
    };
  }

  private secretHashField(username: string): { SecretHash?: string } {
    const { SECRET_HASH } = this.secretHash(username);
    return SECRET_HASH ? { SecretHash: SECRET_HASH } : {};
  }

  private async send<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const name = error instanceof Error ? error.name : 'UnknownError';
      const message = error instanceof Error ? error.message : String(error);
      const awsError = error as {
        $metadata?: { httpStatusCode?: number; requestId?: string };
        Code?: string;
      };
      const misconfigured = /secret ?hash|configured with secret|not enabled for|auth flow not enabled/i.test(message);
      const kind = misconfigured ? 'MISCONFIGURED' : (errorKinds[name] ?? 'UNAVAILABLE');
      this.logger?.warn(
        {
          cognitoError: name,
          cognitoCode: awsError.Code,
          cognitoMessage: message,
          cognitoHttpStatus: awsError.$metadata?.httpStatusCode,
          cognitoRequestId: awsError.$metadata?.requestId,
          cognitoRegion: this.config.region,
          cognitoUserPoolId: this.config.userPoolId,
          awsProfile: process.env.AWS_PROFILE || undefined,
          kind,
        },
        misconfigured ? 'cognito.request.misconfigured' : 'cognito.request.failed',
      );
      throw new IdentityProviderError(kind, message);
    }
  }
}

function parseJsonList(value: string | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(value ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function parseJsonRecord(value: string | undefined): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(value ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function toTokens(result: AuthenticationResultType | undefined): ProviderTokens {
  if (!result?.IdToken || !result.AccessToken) {
    throw new IdentityProviderError('UNAVAILABLE');
  }
  return {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken,
    expiresIn: result.ExpiresIn ?? 3600,
  };
}

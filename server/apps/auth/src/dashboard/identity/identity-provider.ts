export type ProviderTokens = {
  idToken: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
};

export type IdentityClaims = {
  sub: string;
  /** Cognito's internal username; required to refresh tokens when a client secret is used. */
  username: string;
  email: string;
  emailVerified: boolean;
  name?: string;
};

export type IdentityErrorKind =
  | 'INVALID_CREDENTIALS'
  | 'USER_NOT_CONFIRMED'
  | 'NEW_PASSWORD_REQUIRED'
  | 'PASSWORD_RESET_REQUIRED'
  | 'UNSUPPORTED_CHALLENGE'
  | 'INVALID_CODE'
  | 'CODE_EXPIRED'
  | 'INVALID_PASSWORD'
  | 'USER_EXISTS'
  | 'USER_NOT_FOUND'
  | 'INVALID_PARAMETER'
  | 'DELIVERY_FAILED'
  | 'LIMIT_EXCEEDED'
  | 'ACCESS_DENIED'
  | 'AWS_CREDENTIALS_INVALID'
  | 'USER_POOL_NOT_FOUND'
  | 'TOKEN_REJECTED'
  | 'MISCONFIGURED'
  | 'UNAVAILABLE';

export class IdentityProviderError extends Error {
  constructor(
    readonly kind: IdentityErrorKind,
    message: string = kind,
  ) {
    super(message);
    this.name = 'IdentityProviderError';
  }
}

/** Cognito's `sub` attribute, persisted locally as users.cognito_sub. */
export type AdminCreatedUser = { cognitoSub: string };

export interface IdentityProvider {
  /** Creates a user; Cognito generates and emails the temporary password. */
  adminCreateUser(input: { email: string; firstName: string; lastName: string }): Promise<AdminCreatedUser>;
  /** Deletes a user; a user that does not exist is treated as already deleted. */
  adminDeleteUser(email: string): Promise<void>;
  adminUpdateUser(email: string, attributes: { firstName?: string; lastName?: string }): Promise<void>;
  adminSetEnabled(email: string, enabled: boolean): Promise<void>;

  signIn(username: string, password: string): Promise<ProviderTokens>;
  /** Completes the first sign-in of an administrator-created user by replacing the temporary password. */
  completeNewPassword(
    username: string,
    temporaryPassword: string,
    newPassword: string,
    attributes?: Record<string, string>,
  ): Promise<ProviderTokens>;
  signUp(email: string, password: string, name: string): Promise<void>;
  confirmSignUp(email: string, code: string): Promise<void>;
  resendConfirmationCode(email: string): Promise<void>;
  forgotPassword(email: string): Promise<void>;
  confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void>;
  refresh(refreshToken: string, username: string): Promise<ProviderTokens>;
  revoke(refreshToken: string): Promise<void>;
  verifyIdToken(idToken: string): Promise<IdentityClaims>;
  ssoAuthorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  exchangeAuthorizationCode(code: string, codeVerifier: string, redirectUri: string): Promise<ProviderTokens>;
}

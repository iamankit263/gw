import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type DashboardAuthSession = {
  id: string;
  userId: string;
  tokenHash: string;
  cognitoUsername: string;
  refreshTokenEnc: string;
  accessExpiresAt: Date;
  expiresAt: Date;
};

export type NewDashboardAuthSession = Omit<DashboardAuthSession, 'id'>;

const columns = `
  "id", "user_id" AS "userId", "token_hash" AS "tokenHash",
  "cognito_username" AS "cognitoUsername", "refresh_token_enc" AS "refreshTokenEnc",
  "access_expires_at" AS "accessExpiresAt", "expires_at" AS "expiresAt"
`;

@Injectable()
export class DashboardAuthSessionRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async create(session: NewDashboardAuthSession): Promise<DashboardAuthSession> {
    const rows: DashboardAuthSession[] = await this.dataSource.query(
      `INSERT INTO "dash_auth"."auth_sessions"
         ("user_id", "token_hash", "cognito_username", "refresh_token_enc",
          "access_expires_at", "expires_at")
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${columns}`,
      [
        session.userId,
        session.tokenHash,
        session.cognitoUsername,
        session.refreshTokenEnc,
        session.accessExpiresAt,
        session.expiresAt,
      ],
    );
    return rows[0] as DashboardAuthSession;
  }

  /** Returns the session only while it is neither revoked nor expired. */
  async findActiveByTokenHash(tokenHash: string): Promise<DashboardAuthSession | null> {
    const rows: DashboardAuthSession[] = await this.dataSource.query(
      `SELECT ${columns} FROM "dash_auth"."auth_sessions"
       WHERE "token_hash" = $1 AND "revoked_at" IS NULL AND "expires_at" > now()`,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async updateTokens(id: string, update: { accessExpiresAt: Date; refreshTokenEnc?: string }): Promise<void> {
    await this.dataSource.query(
      `UPDATE "dash_auth"."auth_sessions"
       SET "access_expires_at" = $2, "refresh_token_enc" = COALESCE($3, "refresh_token_enc")
       WHERE "id" = $1 AND "revoked_at" IS NULL`,
      [id, update.accessExpiresAt, update.refreshTokenEnc ?? null],
    );
  }

  async revoke(id: string): Promise<void> {
    await this.dataSource.query(
      'UPDATE "dash_auth"."auth_sessions" SET "revoked_at" = now() WHERE "id" = $1 AND "revoked_at" IS NULL',
      [id],
    );
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.dataSource.query(
      'UPDATE "dash_auth"."auth_sessions" SET "revoked_at" = now() WHERE "user_id" = $1 AND "revoked_at" IS NULL',
      [userId],
    );
  }

  async deleteExpired(): Promise<void> {
    await this.dataSource.query(
      `DELETE FROM "dash_auth"."auth_sessions"
       WHERE "expires_at" < now() - interval '1 day' OR "revoked_at" < now() - interval '1 day'`,
    );
  }
}

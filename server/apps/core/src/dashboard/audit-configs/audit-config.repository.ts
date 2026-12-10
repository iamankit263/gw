import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RpcException } from '@nestjs/microservices';

export type AuditConfig = { id: string; tableName: string; enabled: boolean; createdAt: string; updatedAt: string };
export type CreateAuditConfigInput = { tableName: string; enabled?: boolean };
export type UpdateAuditConfigInput = { enabled: boolean };

const returningColumns = `"id", "table_name" AS "tableName", "enabled", "created_at" AS "createdAt", "updated_at" AS "updatedAt"`;

@Injectable()
export class AuditConfigRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(): Promise<AuditConfig[]> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(`SELECT ${returningColumns} FROM "dash_core"."audit_configs" ORDER BY "table_name"`);
    return rows.map(toAuditConfig);
  }

  async findById(id: string): Promise<AuditConfig | null> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(`SELECT ${returningColumns} FROM "dash_core"."audit_configs" WHERE "id" = $1`, [id]);
    return rows[0] ? toAuditConfig(rows[0]) : null;
  }

  async create(input: CreateAuditConfigInput): Promise<AuditConfig> {
    try {
      const rows: Record<string, unknown>[] = await this.dataSource.query(
        `INSERT INTO "dash_core"."audit_configs" ("table_name", "enabled") VALUES ($1, $2) RETURNING ${returningColumns}`,
        [input.tableName, input.enabled ?? true],
      );
      const row = rows[0];
      if (!row) throw new Error('Database did not return the created audit config');
      return toAuditConfig(row);
    } catch (error) {
      throw translateError(error);
    }
  }

  async update(id: string, input: UpdateAuditConfigInput): Promise<AuditConfig | null> {
    try {
      const rows: Record<string, unknown>[] = await this.dataSource.query(
        `UPDATE "dash_core"."audit_configs" SET "enabled" = $1, "updated_at" = now() WHERE "id" = $2 RETURNING ${returningColumns}`,
        [input.enabled, id],
      );
      return rows[0] ? toAuditConfig(rows[0]) : null;
    } catch (error) {
      throw translateError(error);
    }
  }
}

function toAuditConfig(row: Record<string, unknown>): AuditConfig {
  return {
    id: String(row.id),
    tableName: String(row.tableName),
    enabled: Boolean(row.enabled),
    createdAt: new Date(String(row.createdAt)).toISOString(),
    updatedAt: new Date(String(row.updatedAt)).toISOString(),
  };
}

function translateError(error: unknown): unknown {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    return new RpcException({ status: 409, code: 'AUDIT_CONFIG_TABLE_CONFLICT', message: 'An audit config for this table already exists' });
  }
  return error;
}

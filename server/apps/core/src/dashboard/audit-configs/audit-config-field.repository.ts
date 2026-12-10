import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type AuditConfigField = { id: string; auditConfigId: string; columnName: string; enabled: boolean; createdAt: string; updatedAt: string };
export type UpsertAuditConfigFieldInput = { columnName: string; enabled: boolean };

const returningColumns = `"id", "audit_config_id" AS "auditConfigId", "column_name" AS "columnName", "enabled", "created_at" AS "createdAt", "updated_at" AS "updatedAt"`;

@Injectable()
export class AuditConfigFieldRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAllByAuditConfigId(auditConfigId: string): Promise<AuditConfigField[]> {
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT ${returningColumns} FROM "dash_core"."audit_config_fields" WHERE "audit_config_id" = $1 ORDER BY "column_name"`,
      [auditConfigId],
    );
    return rows.map(toAuditConfigField);
  }

  async upsertMany(auditConfigId: string, fields: UpsertAuditConfigFieldInput[]): Promise<AuditConfigField[]> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      for (const field of fields) {
        await runner.query(
          `INSERT INTO "dash_core"."audit_config_fields" ("audit_config_id", "column_name", "enabled")
           VALUES ($1, $2, $3)
           ON CONFLICT ("audit_config_id", "column_name") DO UPDATE SET "enabled" = EXCLUDED."enabled", "updated_at" = now()`,
          [auditConfigId, field.columnName, field.enabled],
        );
      }
      await runner.commitTransaction();
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
    return this.findAllByAuditConfigId(auditConfigId);
  }
}

function toAuditConfigField(row: Record<string, unknown>): AuditConfigField {
  return {
    id: String(row.id),
    auditConfigId: String(row.auditConfigId),
    columnName: String(row.columnName),
    enabled: Boolean(row.enabled),
    createdAt: new Date(String(row.createdAt)).toISOString(),
    updatedAt: new Date(String(row.updatedAt)).toISOString(),
  };
}

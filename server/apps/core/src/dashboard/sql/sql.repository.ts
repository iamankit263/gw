import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type SqlTable = { schema: string; name: string; columnCount: number; columns: string[] };
export type RawSqlResult = { columns: string[]; rows: Record<string, unknown>[] };

const excludedTableNames = ['users', 'migrations'] as const;

type QueryClient = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; fields?: { name: string }[] }>;
  release: () => void;
};
type PgPool = { connect: () => Promise<QueryClient> };

function databaseUnavailable(): RpcException {
  return new RpcException({ status: 503, code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable' });
}

@Injectable()
export class SqlRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listTables(): Promise<SqlTable[]> {
    const result = await this.withReadOnlyClient((client) =>
      client.query(
        `SELECT table_schema AS schema, table_name AS name, count(*)::int AS column_count,
                json_agg(column_name ORDER BY ordinal_position) AS columns
         FROM information_schema.columns
         WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
           AND lower(table_name) <> ALL($1::text[])
         GROUP BY table_schema, table_name
         ORDER BY table_schema, table_name`,
        [excludedTableNames],
      ),
    );
    return result.rows.map((row) => ({
      schema: String(row.schema),
      name: String(row.name),
      columnCount: Number(row.column_count),
      columns: readColumnNames(row.columns),
    }));
  }

  async executeReadOnly(statement: string, fetchLimit: number | 'ALL'): Promise<RawSqlResult> {
    const result = await this.withReadOnlyClient(async (client) => {
      const plan = await client.query(`EXPLAIN (FORMAT JSON) ${statement}`);
      if (planReferencesRestrictedTable(plan.rows[0]?.['QUERY PLAN'])) {
        throw new Error('Queries against the users and migrations tables are not allowed');
      }
      await client.query(`DECLARE dashboard_sql_cursor NO SCROLL CURSOR FOR ${statement}`);
      return client.query(`FETCH ${fetchLimit} FROM dashboard_sql_cursor`);
    });
    return { columns: result.fields?.map((field) => field.name) ?? Object.keys(result.rows[0] ?? {}), rows: result.rows };
  }

  private async withReadOnlyClient<T>(work: (client: QueryClient) => Promise<T>): Promise<T> {
    const client = await this.getPool().connect();
    try {
      await client.query('BEGIN READ ONLY');
      await client.query("SET LOCAL statement_timeout = '15000'");
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private getPool(): PgPool {
    if (!this.dataSource.isInitialized) throw databaseUnavailable();
    const driver = this.dataSource.driver as { master?: PgPool };
    if (!driver.master) throw databaseUnavailable();
    return driver.master;
  }
}

function planReferencesRestrictedTable(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(planReferencesRestrictedTable);
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const relationName = record['Relation Name'];
  if (typeof relationName === 'string' && excludedTableNames.some((tableName) => tableName === relationName.toLowerCase())) {
    return true;
  }
  return Object.values(record).some(planReferencesRestrictedTable);
}

function readColumnNames(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((column): column is string => typeof column === 'string')) {
    throw new Error('Database returned invalid table column metadata');
  }
  return value;
}

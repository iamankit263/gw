import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { SqlRepository, type SqlTable } from './sql.repository.js';
import { prepareSelectQuery } from './prepare-select-query.js';

export type SqlResult = { columns: string[]; rows: string[][]; rowCount: number; columnCount: number; truncated: boolean };

const maxRows = 500;

@Injectable()
export class SqlService {
  constructor(private readonly repository: SqlRepository) {}

  listTables(): Promise<SqlTable[]> {
    return this.repository.listTables();
  }

  runSelect(sql: string): Promise<SqlResult> {
    return this.executeSelect(sql, false);
  }

  runSelectForExport(sql: string): Promise<SqlResult> {
    return this.executeSelect(sql, true);
  }

  private async executeSelect(sql: string, fetchAll: boolean): Promise<SqlResult> {
    const statement = prepareSelectQuery(sql);
    let result;
    try {
      result = await this.repository.executeReadOnly(statement, fetchAll ? 'ALL' : maxRows + 1);
    } catch (error) {
      throw toSqlError(error);
    }

    const truncated = !fetchAll && result.rows.length > maxRows;
    const rows = truncated ? result.rows.slice(0, maxRows) : result.rows;

    return {
      columns: result.columns,
      rows: rows.map((row) => result.columns.map((column) => formatCell(row[column]))),
      rowCount: rows.length,
      columnCount: result.columns.length,
      truncated,
    };
  }
}

function toSqlError(error: unknown): RpcException {
  if (error instanceof RpcException) return error;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = String((error as { message: unknown }).message).split('\n')[0] ?? 'Query failed';
    if (!/password|token|secret/i.test(message)) {
      return new RpcException({ status: 400, code: 'SQL_ERROR', message });
    }
  }
  return new RpcException({ status: 400, code: 'SQL_ERROR', message: 'The query could not be run' });
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace('T', ' ');
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

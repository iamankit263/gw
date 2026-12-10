import { RpcException } from '@nestjs/microservices';

const maxQueryLength = 8000;

const forbidden =
  /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|execute|merge|into|vacuum|reindex|pg_read_file|pg_read_binary_file|pg_ls_dir|lo_import|lo_export)\b/i;

function sqlError(message: string): RpcException {
  return new RpcException({ status: 400, code: 'SQL_ERROR', message });
}

export function prepareSelectQuery(input: string): string {
  const stripped = stripComments(input).trim().replace(/;+\s*$/u, '');
  if (stripped.length === 0 || stripped.length > maxQueryLength) throw sqlError('Enter a single SELECT query');
  if (stripped.includes(';')) throw sqlError('Only a single SELECT statement is allowed');

  const compact = stripped.replace(/\s+/g, ' ').trim();
  if (!/^(select|with)\b/i.test(compact)) throw sqlError('Only SELECT queries are allowed');
  if (forbidden.test(compact)) throw sqlError('Only SELECT queries are allowed');

  return translateSqlServerSelect(stripped);
}

function translateSqlServerSelect(sql: string): string {
  const quoted = sql.replace(/\[([^\]]+)\]/g, (_match, name: string) => `"${name.replace(/"/g, '""')}"`);
  const top = /^\s*select\s+(distinct\s+)?top\s+(\d+)\s+/i.exec(quoted);
  if (!top) return quoted;

  const distinct = top[1] ?? '';
  const withoutTop = quoted.replace(/^\s*select\s+(distinct\s+)?top\s+\d+\s+/i, `SELECT ${distinct}`);
  if (/\blimit\s+\d+\s*$/i.test(withoutTop)) return withoutTop;
  return `${withoutTop} LIMIT ${top[2]}`;
}

function stripComments(sql: string): string {
  let result = '';
  let index = 0;
  while (index < sql.length) {
    const current = sql[index];
    const next = sql[index + 1];
    if (current === "'") {
      const end = readString(sql, index);
      result += sql.slice(index, end);
      index = end;
      continue;
    }
    if (current === '-' && next === '-') {
      while (index < sql.length && sql[index] !== '\n') index += 1;
      result += ' ';
      continue;
    }
    if (current === '/' && next === '*') {
      index += 2;
      while (index < sql.length && !(sql[index] === '*' && sql[index + 1] === '/')) index += 1;
      index = Math.min(sql.length, index + 2);
      result += ' ';
      continue;
    }
    result += current;
    index += 1;
  }
  return result;
}

function readString(sql: string, start: number): number {
  let index = start + 1;
  while (index < sql.length) {
    if (sql[index] === "'" && sql[index + 1] === "'") {
      index += 2;
      continue;
    }
    if (sql[index] === "'") return index + 1;
    index += 1;
  }
  return sql.length;
}

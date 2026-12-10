import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { GetDailySummaryQueryDto, GetExtractionRunsQueryDto } from '@app/common';

export type HealthState = 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
export type EntityHealthItem = {
  source: string;
  entityName: string;
  latestStatus: string;
  latestRunStart: string;
  latestRunEnd: string | null;
  latestRecords: number;
  durationSeconds: number | null;
  latestRetryAttempt: number;
  latestError: string | null;
  lastSuccessTime: string | null;
  lastSuccessRecords: number | null;
  hoursSinceLastSuccess: number | null;
  healthState: HealthState;
};
export type OverviewMetrics = {
  totalRunsToday: number;
  successfulRunsToday: number;
  failedRunsToday: number;
  successRate: number;
  activeRuns: number;
  failedAccountsToday: number;
  totalRecordsExtractedToday: number;
};
export type DailySummaryItem = {
  runDate: string;
  source: string;
  entity: string;
  runTimestamp: string;
  elapsedSeconds: number;
  totalRecords: number;
  totalAccounts: number;
  failedAccounts: number;
  successfulAccounts: number;
  maxRetriesUsed: number;
};
export type PipelineRunItem = {
  id: number;
  accountId: string;
  entityName: string;
  source: string;
  status: string;
  startTime: string;
  endTime: string | null;
  recordsStored: number;
  successCount: number;
  failedCount: number;
  durationSeconds: number | null;
  createdFileName: string | null;
  errorMessage: string | null;
  retryAttempt: number;
  createdAt: string;
  updatedAt: string;
};
export type PipelineRunEventItem = {
  id: number;
  runId: number;
  eventTime: string;
  eventType: string;
  pageNumber: number | null;
  message: string | null;
  metadata: Record<string, unknown> | null;
};
export type FilterOptionsResponse = { sources: string[]; entities: string[]; statuses: string[] };

const CRITICAL_HOURS_WITHOUT_SUCCESS_THRESHOLD = 24;
const DEGRADED_HOURS_WITHOUT_SUCCESS_THRESHOLD = 12;

function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date(String(value)).toISOString();
}

const runColumns = `
  id, account_id AS "accountId", entity_name AS "entityName", source, status,
  start_time AS "startTime", end_time AS "endTime",
  COALESCE(records_stored, 0)::int AS "recordsStored",
  COALESCE(success_count, 0)::int AS "successCount",
  COALESCE(failed_count, 0)::int AS "failedCount",
  duration_seconds AS "durationSeconds",
  created_file_name AS "createdFileName", error_message AS "errorMessage",
  COALESCE(retry_attempt, 0)::int AS "retryAttempt",
  created_at AS "createdAt", updated_at AS "updatedAt"
`;

function toRun(row: Record<string, unknown>): PipelineRunItem {
  return {
    id: Number(row.id),
    accountId: String(row.accountId),
    entityName: String(row.entityName),
    source: String(row.source),
    status: String(row.status),
    startTime: toIsoString(row.startTime),
    endTime: row.endTime ? toIsoString(row.endTime) : null,
    recordsStored: Number(row.recordsStored ?? 0),
    successCount: Number(row.successCount ?? 0),
    failedCount: Number(row.failedCount ?? 0),
    durationSeconds: row.durationSeconds === null || row.durationSeconds === undefined ? null : Number(row.durationSeconds),
    createdFileName: row.createdFileName ? String(row.createdFileName) : null,
    errorMessage: row.errorMessage ? String(row.errorMessage) : null,
    retryAttempt: Number(row.retryAttempt ?? 0),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

@Injectable()
export class ExtractionMonitoringRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async getEntityHealth(): Promise<EntityHealthItem[]> {
    const rows = await this.dataSource.query(`
      SELECT source, entity_name AS "entityName", latest_status AS "latestStatus",
             latest_run_start AS "latestRunStart", latest_run_end AS "latestRunEnd",
             COALESCE(latest_records, 0)::int AS "latestRecords", duration_seconds AS "durationSeconds",
             COALESCE(latest_retry_attempt, 0)::int AS "latestRetryAttempt", latest_error AS "latestError",
             last_success_time AS "lastSuccessTime", last_success_records::int AS "lastSuccessRecords",
             hours_since_last_success AS "hoursSinceLastSuccess"
      FROM "dash_core".v_entity_health
      ORDER BY source, entity_name
    `);
    return rows.map((row: Record<string, unknown>): EntityHealthItem => {
      const hoursSinceLastSuccess = row.hoursSinceLastSuccess !== null && row.hoursSinceLastSuccess !== undefined ? Number(row.hoursSinceLastSuccess) : null;
      const latestStatus = String(row.latestStatus ?? 'UNKNOWN');
      let healthState: HealthState = 'HEALTHY';
      if (latestStatus === 'FAILED' || (hoursSinceLastSuccess !== null && hoursSinceLastSuccess > CRITICAL_HOURS_WITHOUT_SUCCESS_THRESHOLD)) {
        healthState = 'CRITICAL';
      } else if (latestStatus === 'PARTIAL_SUCCESS' || (hoursSinceLastSuccess !== null && hoursSinceLastSuccess > DEGRADED_HOURS_WITHOUT_SUCCESS_THRESHOLD)) {
        healthState = 'DEGRADED';
      }
      return {
        source: String(row.source),
        entityName: String(row.entityName),
        latestStatus,
        latestRunStart: toIsoString(row.latestRunStart),
        latestRunEnd: row.latestRunEnd ? toIsoString(row.latestRunEnd) : null,
        latestRecords: Number(row.latestRecords ?? 0),
        durationSeconds: row.durationSeconds === null || row.durationSeconds === undefined ? null : Number(row.durationSeconds),
        latestRetryAttempt: Number(row.latestRetryAttempt ?? 0),
        latestError: row.latestError ? String(row.latestError) : null,
        lastSuccessTime: row.lastSuccessTime ? toIsoString(row.lastSuccessTime) : null,
        lastSuccessRecords: row.lastSuccessRecords === null || row.lastSuccessRecords === undefined ? null : Number(row.lastSuccessRecords),
        hoursSinceLastSuccess,
        healthState,
      };
    });
  }

  async getTodayMetrics(): Promise<OverviewMetrics> {
    const [row] = await this.dataSource.query(`
      SELECT
        COUNT(*)::int AS "totalRunsToday",
        COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END)::int AS "successfulRunsToday",
        COUNT(CASE WHEN status = 'FAILED' THEN 1 END)::int AS "failedRunsToday",
        COUNT(CASE WHEN status IN ('RUNNING', 'PENDING') THEN 1 END)::int AS "activeRuns",
        COUNT(DISTINCT CASE WHEN status = 'FAILED' THEN account_id END)::int AS "failedAccountsToday",
        COALESCE(SUM(records_stored), 0)::int AS "totalRecordsExtractedToday"
      FROM "dash_core".pipeline_run_state
      WHERE DATE(start_time) = CURRENT_DATE
    `);
    const totalRuns = Number(row?.totalRunsToday ?? 0);
    const successfulRuns = Number(row?.successfulRunsToday ?? 0);
    return {
      totalRunsToday: totalRuns,
      successfulRunsToday: successfulRuns,
      failedRunsToday: Number(row?.failedRunsToday ?? 0),
      successRate: totalRuns > 0 ? Number(((successfulRuns / totalRuns) * 100).toFixed(1)) : 100,
      activeRuns: Number(row?.activeRuns ?? 0),
      failedAccountsToday: Number(row?.failedAccountsToday ?? 0),
      totalRecordsExtractedToday: Number(row?.totalRecordsExtractedToday ?? 0),
    };
  }

  async getDailySummary(filters: GetDailySummaryQueryDto): Promise<DailySummaryItem[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filters.startDate) { params.push(filters.startDate); conditions.push(`run_date >= $${params.length}`); }
    if (filters.endDate) { params.push(filters.endDate); conditions.push(`run_date <= $${params.length}`); }
    if (filters.source) { params.push(filters.source); conditions.push(`source = $${params.length}`); }
    if (filters.entity) { params.push(filters.entity); conditions.push(`entity = $${params.length}`); }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT TO_CHAR(run_date, 'YYYY-MM-DD') AS "runDate", source, entity, run_timestamp AS "runTimestamp",
              elapsed_seconds AS "elapsedSeconds", total_records::int AS "totalRecords",
              total_accounts::int AS "totalAccounts", failed_accounts::int AS "failedAccounts",
              successful_accounts::int AS "successfulAccounts", max_retries_used::int AS "maxRetriesUsed"
       FROM "dash_core".v_api_summary_log ${whereClause}
       ORDER BY run_date DESC, source, entity`,
      params,
    );
    return rows.map((row: Record<string, unknown>): DailySummaryItem => ({
      runDate: String(row.runDate),
      source: String(row.source),
      entity: String(row.entity),
      runTimestamp: toIsoString(row.runTimestamp),
      elapsedSeconds: Number(row.elapsedSeconds ?? 0),
      totalRecords: Number(row.totalRecords ?? 0),
      totalAccounts: Number(row.totalAccounts ?? 0),
      failedAccounts: Number(row.failedAccounts ?? 0),
      successfulAccounts: Number(row.successfulAccounts ?? 0),
      maxRetriesUsed: Number(row.maxRetriesUsed ?? 0),
    }));
  }

  async getExtractionRuns(filters: GetExtractionRunsQueryDto): Promise<{ items: PipelineRunItem[]; totalItems: number }> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filters.source) { params.push(filters.source); conditions.push(`source = $${params.length}`); }
    if (filters.entityName) { params.push(filters.entityName); conditions.push(`entity_name = $${params.length}`); }
    if (filters.accountId) { params.push(`%${filters.accountId}%`); conditions.push(`account_id ILIKE $${params.length}`); }
    if (filters.status) { params.push(filters.status); conditions.push(`status = $${params.length}`); }
    if (filters.startDate) { params.push(filters.startDate); conditions.push(`start_time >= $${params.length}`); }
    if (filters.endDate) { params.push(filters.endDate); conditions.push(`start_time <= $${params.length}`); }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countResult] = await this.dataSource.query(`SELECT COUNT(*)::int AS "totalCount" FROM "dash_core".pipeline_run_state ${whereClause}`, params);
    const totalItems = Number(countResult?.totalCount ?? 0);

    const sortColumnMap: Record<string, string> = {
      start_time: 'start_time', duration_seconds: 'duration_seconds', records_stored: 'records_stored',
      account_id: 'account_id', entity_name: 'entity_name', status: 'status',
    };
    const sortColumn = sortColumnMap[filters.sortBy] ?? 'start_time';
    const sortOrder = filters.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    const page = Math.max(1, filters.page);
    const limit = Math.max(1, Math.min(100, filters.limit));
    const offset = (page - 1) * limit;
    const dataParams = [...params, limit, offset];
    const rows = await this.dataSource.query(
      `SELECT ${runColumns} FROM "dash_core".pipeline_run_state ${whereClause}
       ORDER BY ${sortColumn} ${sortOrder}
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );
    return { items: rows.map(toRun), totalItems };
  }

  async getRunById(id: number): Promise<PipelineRunItem | null> {
    const rows = await this.dataSource.query(`SELECT ${runColumns} FROM "dash_core".pipeline_run_state WHERE id = $1`, [id]);
    return rows[0] ? toRun(rows[0]) : null;
  }

  async getRunEvents(runId: number): Promise<PipelineRunEventItem[]> {
    const rows = await this.dataSource.query(
      `SELECT id, run_id AS "runId", event_time AS "eventTime", event_type AS "eventType",
              page_number AS "pageNumber", message, metadata
       FROM "dash_core".pipeline_run_events WHERE run_id = $1
       ORDER BY event_time ASC, id ASC`,
      [runId],
    );
    return rows.map((row: Record<string, unknown>): PipelineRunEventItem => ({
      id: Number(row.id),
      runId: Number(row.runId),
      eventTime: toIsoString(row.eventTime),
      eventType: String(row.eventType),
      pageNumber: row.pageNumber === null || row.pageNumber === undefined ? null : Number(row.pageNumber),
      message: row.message ? String(row.message) : null,
      metadata: (row.metadata as Record<string, unknown>) ?? null,
    }));
  }

  async getFilterOptions(): Promise<FilterOptionsResponse> {
    const [row] = await this.dataSource.query(`
      SELECT
        (SELECT COALESCE(json_agg(DISTINCT source), '[]'::json) FROM "dash_core".pipeline_run_state) AS sources,
        (SELECT COALESCE(json_agg(DISTINCT entity_name), '[]'::json) FROM "dash_core".pipeline_run_state) AS entities,
        (SELECT COALESCE(json_agg(DISTINCT status), '[]'::json) FROM "dash_core".pipeline_run_state) AS statuses
    `);
    return {
      sources: Array.isArray(row?.sources) ? row.sources : [],
      entities: Array.isArray(row?.entities) ? row.entities : [],
      statuses: Array.isArray(row?.statuses) ? row.statuses : [],
    };
  }
}

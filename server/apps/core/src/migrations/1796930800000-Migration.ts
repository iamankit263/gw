import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796930800000 implements MigrationInterface {
    name = 'Migration1796930800000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "btree_gin"`);
        await queryRunner.query(`CREATE TABLE "dash_core"."pipeline_run_state" (
            id                  BIGSERIAL PRIMARY KEY,
            account_id          VARCHAR(255) NOT NULL,
            entity_name         VARCHAR(255) NOT NULL,
            source              VARCHAR(50) NOT NULL DEFAULT 'guesty',
            status              VARCHAR(50) NOT NULL,
            start_time          TIMESTAMPTZ NOT NULL,
            end_time            TIMESTAMPTZ,
            records_stored      INTEGER DEFAULT 0,
            success_count       INTEGER DEFAULT 0,
            failed_count        INTEGER DEFAULT 0,
            duration_seconds    NUMERIC(10, 3),
            created_file_name   VARCHAR(1024),
            error_message       TEXT,
            retry_attempt       INTEGER DEFAULT 0,
            created_at          TIMESTAMPTZ DEFAULT NOW(),
            updated_at          TIMESTAMPTZ DEFAULT NOW()
        )`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_account_entity ON "dash_core".pipeline_run_state(account_id, entity_name)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_source ON "dash_core".pipeline_run_state(source, entity_name)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_start_time ON "dash_core".pipeline_run_state(start_time DESC)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_status ON "dash_core".pipeline_run_state(status)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_health_latest ON "dash_core".pipeline_run_state(source, entity_name, start_time DESC)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_health_success ON "dash_core".pipeline_run_state(source, entity_name, end_time DESC) WHERE status IN ('SUCCESS', 'PARTIAL_SUCCESS')`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_prs_account_entity_source_start_retry ON "dash_core".pipeline_run_state(account_id, entity_name, source, start_time DESC, retry_attempt DESC)`);

        await queryRunner.query(`CREATE TABLE "dash_core"."pipeline_run_events" (
            id                  BIGSERIAL PRIMARY KEY,
            run_id              BIGINT NOT NULL REFERENCES "dash_core".pipeline_run_state(id) ON DELETE CASCADE,
            event_time          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            event_type          VARCHAR(50) NOT NULL,
            page_number         INTEGER,
            message             TEXT,
            metadata            JSONB
        )`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_pre_run_id ON "dash_core".pipeline_run_events(run_id)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_pre_type ON "dash_core".pipeline_run_events(run_id, event_type)`);
        await queryRunner.query(`CREATE INDEX idx_dash_core_pre_metadata ON "dash_core".pipeline_run_events USING GIN (metadata)`);

        await queryRunner.query(`CREATE OR REPLACE VIEW "dash_core".v_api_summary_log AS
            SELECT
              DATE(start_time) AS run_date, source, entity_name AS entity,
              MAX(start_time) AS run_timestamp,
              ROUND(SUM(duration_seconds)::numeric, 3) AS elapsed_seconds,
              SUM(records_stored) AS total_records,
              COUNT(DISTINCT account_id) AS total_accounts,
              COUNT(DISTINCT CASE WHEN status = 'FAILED' THEN account_id END) AS failed_accounts,
              COUNT(DISTINCT CASE WHEN status = 'SUCCESS' THEN account_id END) AS successful_accounts,
              MAX(retry_attempt) AS max_retries_used
            FROM "dash_core".pipeline_run_state
            GROUP BY DATE(start_time), source, entity_name
        `);

        await queryRunner.query(`CREATE OR REPLACE VIEW "dash_core".v_entity_health AS
            WITH latest_attempt AS (
              SELECT DISTINCT ON (source, entity_name)
                source, entity_name, status, start_time, end_time, records_stored,
                duration_seconds, retry_attempt, error_message
              FROM "dash_core".pipeline_run_state
              ORDER BY source, entity_name, start_time DESC
            ),
            last_success AS (
              SELECT DISTINCT ON (source, entity_name)
                source, entity_name, end_time AS last_success_time, records_stored AS last_success_records
              FROM "dash_core".pipeline_run_state
              WHERE status IN ('SUCCESS', 'PARTIAL_SUCCESS')
              ORDER BY source, entity_name, end_time DESC
            )
            SELECT
              l.source, l.entity_name, l.status AS latest_status,
              l.start_time AS latest_run_start, l.end_time AS latest_run_end,
              l.records_stored AS latest_records, l.duration_seconds,
              l.retry_attempt AS latest_retry_attempt, l.error_message AS latest_error,
              s.last_success_time, s.last_success_records,
              ROUND(EXTRACT(EPOCH FROM (NOW() - s.last_success_time)) / 3600, 1) AS hours_since_last_success
            FROM latest_attempt l
            LEFT JOIN last_success s USING (source, entity_name)
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP VIEW "dash_core".v_entity_health`);
        await queryRunner.query(`DROP VIEW "dash_core".v_api_summary_log`);
        await queryRunner.query(`DROP TABLE "dash_core"."pipeline_run_events"`);
        await queryRunner.query(`DROP TABLE "dash_core"."pipeline_run_state"`);
    }

}

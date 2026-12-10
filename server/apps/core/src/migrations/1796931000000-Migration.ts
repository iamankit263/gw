import { MigrationInterface, QueryRunner } from "typeorm";

const auditColumns = `
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "created_by" VARCHAR(255),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_by" VARCHAR(255)
`;

export class Migration1796931000000 implements MigrationInterface {
    name = 'Migration1796931000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "dash_core"."franchise_configuration_master"
              ADD COLUMN "corp_franchise" VARCHAR(20) DEFAULT 'Franchise',
              ADD CONSTRAINT "CHK_dash_core_fcm_corp_franchise" CHECK ("corp_franchise" IN ('Corporate', 'Franchise'))
        `);

        await queryRunner.query(`CREATE TABLE "dash_core"."config_default_setup" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "organization_id" UUID NOT NULL,
            "config_type" VARCHAR(30) NOT NULL,
            "name" VARCHAR(100) NOT NULL,
            "is_default" BOOLEAN NOT NULL DEFAULT false,
            ${auditColumns},
            CONSTRAINT "FK_dash_core_cds_organization" FOREIGN KEY ("organization_id") REFERENCES "dash_core"."organizations" ("id") ON DELETE CASCADE,
            CONSTRAINT "CHK_dash_core_cds_type" CHECK ("config_type" IN ('rates', 'guest_service_fee'))
        )`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_config_default_setup_default" ON "dash_core"."config_default_setup" ("organization_id", "config_type") WHERE "is_default" = true`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_config_default_setup_name" ON "dash_core"."config_default_setup" ("organization_id", "config_type", lower("name"))`);

        await queryRunner.query(`CREATE TABLE "dash_core"."rate_defaults" (
            "setup_id" UUID PRIMARY KEY REFERENCES "dash_core"."config_default_setup" ("id") ON DELETE CASCADE,
            "trust_state" BOOLEAN NOT NULL,
            "royalty_pct" NUMERIC(9,6) NOT NULL,
            "royalty_charged_on" VARCHAR(20) NOT NULL,
            "brand_fund_pct" NUMERIC(9,6) NOT NULL,
            "brand_fund_charged_on" VARCHAR(20) NOT NULL,
            "admin_fee_pct" NUMERIC(9,6) NOT NULL,
            CONSTRAINT "CHK_dash_core_rd_charged_on" CHECK ("royalty_charged_on" IN ('net_revenue', 'gross_revenue') AND "brand_fund_charged_on" IN ('net_revenue', 'gross_revenue')),
            CONSTRAINT "CHK_dash_core_rd_pct" CHECK ("royalty_pct" BETWEEN 0 AND 1 AND "brand_fund_pct" BETWEEN 0 AND 1 AND "admin_fee_pct" BETWEEN 0 AND 1)
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."gs_fee_defaults" (
            "setup_id" UUID PRIMARY KEY REFERENCES "dash_core"."config_default_setup" ("id") ON DELETE CASCADE,
            "enrolled" BOOLEAN NOT NULL,
            "per_reservation_fee" NUMERIC(12,2),
            "flat_fee" NUMERIC(12,2),
            CONSTRAINT "CHK_dash_core_gfd_amounts" CHECK (COALESCE("per_reservation_fee", 0) >= 0 AND COALESCE("flat_fee", 0) >= 0)
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."gs_fee_default_sources" (
            "setup_id" UUID NOT NULL REFERENCES "dash_core"."gs_fee_defaults" ("setup_id") ON DELETE CASCADE,
            "source" VARCHAR(30) NOT NULL,
            PRIMARY KEY ("setup_id", "source")
        )`);

        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_trust_config" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "franchise_id" UUID NOT NULL REFERENCES "dash_core"."franchise_configuration_master" ("id") ON DELETE CASCADE,
            "start_date" DATE NOT NULL,
            "trust_state" BOOLEAN NOT NULL,
            "note" TEXT,
            ${auditColumns},
            CONSTRAINT "UQ_dash_core_ftc_start" UNIQUE ("franchise_id", "start_date")
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_rate_config" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "franchise_id" UUID NOT NULL REFERENCES "dash_core"."franchise_configuration_master" ("id") ON DELETE CASCADE,
            "rate_type" VARCHAR(20) NOT NULL,
            "start_date" DATE NOT NULL,
            "rate_pct" NUMERIC(9,6) NOT NULL,
            "charged_on" VARCHAR(20),
            "note" TEXT,
            ${auditColumns},
            CONSTRAINT "UQ_dash_core_frc_start" UNIQUE ("franchise_id", "rate_type", "start_date"),
            CONSTRAINT "CHK_dash_core_frc_type" CHECK ("rate_type" IN ('royalty', 'brand_fund', 'admin_fee')),
            CONSTRAINT "CHK_dash_core_frc_pct" CHECK ("rate_pct" BETWEEN 0 AND 1),
            CONSTRAINT "CHK_dash_core_frc_charged_on" CHECK (
              ("rate_type" = 'admin_fee' AND "charged_on" IS NULL)
              OR ("rate_type" <> 'admin_fee' AND "charged_on" IN ('net_revenue', 'gross_revenue'))
            )
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_gs_config" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "franchise_id" UUID NOT NULL REFERENCES "dash_core"."franchise_configuration_master" ("id") ON DELETE CASCADE,
            "start_date" DATE NOT NULL,
            "enrolled" BOOLEAN NOT NULL,
            "per_reservation_fee" NUMERIC(12,2),
            "flat_fee" NUMERIC(12,2),
            "note" TEXT,
            ${auditColumns},
            CONSTRAINT "UQ_dash_core_fgsc_start" UNIQUE ("franchise_id", "start_date"),
            CONSTRAINT "CHK_dash_core_fgsc_amounts" CHECK (COALESCE("per_reservation_fee", 0) >= 0 AND COALESCE("flat_fee", 0) >= 0)
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_gs_config_sources" (
            "config_id" UUID NOT NULL REFERENCES "dash_core"."franchise_gs_config" ("id") ON DELETE CASCADE,
            "source" VARCHAR(30) NOT NULL,
            PRIMARY KEY ("config_id", "source")
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_gmf_config" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "franchise_id" UUID NOT NULL REFERENCES "dash_core"."franchise_configuration_master" ("id") ON DELETE CASCADE,
            "start_date" DATE NOT NULL,
            "note" TEXT,
            ${auditColumns},
            CONSTRAINT "UQ_dash_core_fgmfc_start" UNIQUE ("franchise_id", "start_date")
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_gmf_config_sources" (
            "config_id" UUID NOT NULL REFERENCES "dash_core"."franchise_gmf_config" ("id") ON DELETE CASCADE,
            "source" VARCHAR(30) NOT NULL,
            "ota_commission_pct" NUMERIC(9,6) NOT NULL DEFAULT 0,
            "merchant_fee_pct" NUMERIC(9,6) NOT NULL DEFAULT 0,
            "commission_charged_on" VARCHAR(20) NOT NULL DEFAULT 'sub_total',
            PRIMARY KEY ("config_id", "source"),
            CONSTRAINT "CHK_dash_core_fgmfcs_charged_on" CHECK ("commission_charged_on" IN ('sub_total', 'total_charges')),
            CONSTRAINT "CHK_dash_core_fgmfcs_pct" CHECK ("ota_commission_pct" BETWEEN 0 AND 1 AND "merchant_fee_pct" BETWEEN 0 AND 1)
        )`);

        // The Reservation Sources master is shared by every franchise, so it gets its own permission,
        // seeded from whatever each role already has on Franchise Setup.
        await queryRunner.query(`
            INSERT INTO "dash_core"."features" ("code", "name", "route", "display_order", "is_system_level", "is_active")
            SELECT 'reservation-sources', 'Reservation Sources', '/franchise/reservation-sources', 35, false, true
            WHERE NOT EXISTS (SELECT 1 FROM "dash_core"."features" WHERE "code" = 'reservation-sources')
        `);
        await queryRunner.query(`
            INSERT INTO "dash_core"."role_permission_configs" ("role_id", "feature_key", "can_view", "can_create", "can_edit", "can_delete")
            SELECT r."id", 'reservation-sources',
                   COALESCE(fs."can_view", false), COALESCE(fs."can_create", false),
                   COALESCE(fs."can_edit", false), COALESCE(fs."can_delete", false)
            FROM "dash_core"."roles" r
            LEFT JOIN "dash_core"."role_permission_configs" fs ON fs."role_id" = r."id" AND fs."feature_key" = 'franchise-setup'
            ON CONFLICT ("role_id", "feature_key") DO NOTHING
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "dash_core"."role_permission_configs" WHERE "feature_key" = 'reservation-sources'`);
        await queryRunner.query(`DELETE FROM "dash_core"."features" WHERE "code" = 'reservation-sources'`);
        for (const table of [
            'franchise_gmf_config_sources', 'franchise_gmf_config', 'franchise_gs_config_sources', 'franchise_gs_config',
            'franchise_rate_config', 'franchise_trust_config', 'gs_fee_default_sources', 'gs_fee_defaults',
            'rate_defaults', 'config_default_setup',
        ]) {
            await queryRunner.query(`DROP TABLE "dash_core"."${table}"`);
        }
        await queryRunner.query(`ALTER TABLE "dash_core"."franchise_configuration_master" DROP CONSTRAINT "CHK_dash_core_fcm_corp_franchise", DROP COLUMN "corp_franchise"`);
    }

}

import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796931100000 implements MigrationInterface {
    name = 'Migration1796931100000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_onboarding_drafts" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "location_id" UUID NOT NULL UNIQUE,
            "signed_date" DATE,
            "go_live_date" DATE,
            "territory_tier" VARCHAR(100),
            "franchise_status" VARCHAR(100),
            "rates_setup_id" UUID REFERENCES "dash_core"."config_default_setup" ("id") ON DELETE SET NULL,
            "gs_setup_id" UUID REFERENCES "dash_core"."config_default_setup" ("id") ON DELETE SET NULL,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT "FK_dash_core_fod_location" FOREIGN KEY ("location_id") REFERENCES "dash_core"."locations" ("id") ON DELETE RESTRICT
        )`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "dash_core"."franchise_onboarding_drafts"`);
    }

}

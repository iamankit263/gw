import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796930400000 implements MigrationInterface {
    name = 'Migration1796930400000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "dash_core"."franchise_configuration_master" (
            "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            "settings" JSONB NOT NULL DEFAULT '{}'::jsonb,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."locations" (
            "id" UUID NOT NULL DEFAULT gen_random_uuid(),
            "legal_entity_id" UUID NOT NULL,
            "name" VARCHAR(150) NOT NULL,
            "code" VARCHAR(50) NOT NULL,
            "address" VARCHAR(255),
            "city" VARCHAR(100),
            "state" VARCHAR(100),
            "country" VARCHAR(100),
            "postal_code" VARCHAR(20),
            "room_count" INTEGER NOT NULL DEFAULT 0,
            "manager_name" VARCHAR(150),
            "franchise_id" UUID UNIQUE REFERENCES "dash_core"."franchise_configuration_master" ("id"),
            "status" VARCHAR(100),
            "territory_tier" VARCHAR(100),
            "fa_signed_date" DATE,
            "go_live_date" DATE,
            "account_name" VARCHAR(150),
            "client_id" VARCHAR(255),
            "client_secret_enc" TEXT,
            "is_active" BOOLEAN NOT NULL DEFAULT true,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT "PK_dash_core_locations" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_dash_core_locations_code" UNIQUE ("code"),
            CONSTRAINT "FK_dash_core_locations_legal_entity_id" FOREIGN KEY ("legal_entity_id") REFERENCES "dash_core"."legal_entities" ("id") ON DELETE RESTRICT
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_dash_core_locations_legal_entity_id" ON "dash_core"."locations" ("legal_entity_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "dash_core"."locations"`);
        await queryRunner.query(`DROP TABLE "dash_core"."franchise_configuration_master"`);
    }

}

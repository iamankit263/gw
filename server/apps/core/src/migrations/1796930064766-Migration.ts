import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796930064766 implements MigrationInterface {
    name = 'Migration1796930064766'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "dash_core"`);
        await queryRunner.query(`CREATE TABLE "dash_core"."roles" ("id" SERIAL NOT NULL, "name" character varying(64) NOT NULL, "description" character varying(500), "is_system_role" boolean NOT NULL DEFAULT false, "scope_type" character varying(16) NOT NULL, "organization_id" uuid, "legal_entity_id" uuid, "location_ids" uuid array NOT NULL DEFAULT '{}', "is_template" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "created_by" uuid, "updated_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "dash_core"."features" ("id" SERIAL NOT NULL, "parent_id" integer, "code" character varying(120) NOT NULL, "name" character varying(150) NOT NULL, "route" character varying(255), "icon" character varying(100), "display_order" integer NOT NULL DEFAULT '0', "is_system_level" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_5c1e336df2f4a7051e5bf08a941" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "dash_core"."user_roles" ("id" SERIAL NOT NULL, "user_id" uuid NOT NULL, "role_id" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8acd5cf26ebd158416f477de799" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "dash_core"."user_locations" ("user_id" uuid NOT NULL, "location_id" uuid NOT NULL, CONSTRAINT "PK_aac5bef9251764c6f9efc0bab40" PRIMARY KEY ("user_id", "location_id"))`);
        await queryRunner.query(`CREATE TABLE "dash_core"."audit_logs" ("id" SERIAL NOT NULL, "actor_id" uuid, "action" character varying(100) NOT NULL, "resource_type" character varying(100) NOT NULL, "resource_id" character varying(150), "before" jsonb, "after" jsonb, "ip" inet, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`);

        // Raw-SQL business domain tables (no TypeORM entity, matching the original backend's repository style).
        await queryRunner.query(`CREATE TABLE "dash_core"."organizations" (
            "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
            "name" character varying(200) NOT NULL,
            "code" character varying(64) NOT NULL,
            "is_active" boolean NOT NULL DEFAULT true,
            "status" character varying(50) NOT NULL DEFAULT 'active',
            "address" text,
            "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "UQ_dash_core_organizations_code" UNIQUE ("code"),
            CONSTRAINT "PK_dash_core_organizations_id" PRIMARY KEY ("id")
        )`);
        // segment_id/division_id are plain columns (no FK) until the segments/divisions reference-data domains are ported.
        await queryRunner.query(`CREATE TABLE "dash_core"."legal_entities" (
            "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
            "organization_id" uuid NOT NULL,
            "segment_id" uuid,
            "division_id" uuid,
            "name" character varying(200) NOT NULL,
            "code" character varying(64) NOT NULL,
            "legal_name" character varying(255) NOT NULL,
            "entity_type" character varying(50) NOT NULL,
            "is_active" boolean NOT NULL DEFAULT true,
            "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "UQ_dash_core_legal_entities_code" UNIQUE ("code"),
            CONSTRAINT "PK_dash_core_legal_entities_id" PRIMARY KEY ("id"),
            CONSTRAINT "FK_dash_core_legal_entities_organization_id" FOREIGN KEY ("organization_id") REFERENCES "dash_core"."organizations"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_dash_core_legal_entities_organization_id" ON "dash_core"."legal_entities" ("organization_id")`);

        // The dash_auth.users.legal_entity_id column references this table cross-schema (both schemas live in the same database).
        await queryRunner.query(`ALTER TABLE "dash_auth"."users" ADD CONSTRAINT "FK_dash_auth_users_legal_entity_id" FOREIGN KEY ("legal_entity_id") REFERENCES "dash_core"."legal_entities"("id") ON DELETE SET NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "dash_auth"."users" DROP CONSTRAINT "FK_dash_auth_users_legal_entity_id"`);
        await queryRunner.query(`DROP TABLE "dash_core"."legal_entities"`);
        await queryRunner.query(`DROP TABLE "dash_core"."organizations"`);
        await queryRunner.query(`DROP TABLE "dash_core"."audit_logs"`);
        await queryRunner.query(`DROP TABLE "dash_core"."user_locations"`);
        await queryRunner.query(`DROP TABLE "dash_core"."user_roles"`);
        await queryRunner.query(`DROP TABLE "dash_core"."features"`);
        await queryRunner.query(`DROP TABLE "dash_core"."roles"`);
    }

}

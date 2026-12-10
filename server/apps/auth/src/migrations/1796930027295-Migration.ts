import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796930027295 implements MigrationInterface {
    name = 'Migration1796930027295'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "dash_auth"`);
        await queryRunner.query(`CREATE TABLE "dash_auth"."users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "first_name" character varying(100) NOT NULL, "last_name" character varying(100) NOT NULL, "email" character varying(255) NOT NULL, "cognito_sub" character varying(64), "role_id" integer NOT NULL, "legal_entity_id" uuid, "preferred_language" character varying(8), "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "dash_auth"."auth_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "token_hash" character varying NOT NULL, "cognito_username" character varying NOT NULL, "refresh_token_enc" character varying NOT NULL, "access_expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_dash_auth_sessions_id" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_dash_auth_sessions_token_hash" ON "dash_auth"."auth_sessions" ("token_hash")`);
        await queryRunner.query(`CREATE INDEX "IDX_dash_auth_sessions_user_id" ON "dash_auth"."auth_sessions" ("user_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "dash_auth"."auth_sessions"`);
        await queryRunner.query(`DROP TABLE "dash_auth"."users"`);
    }

}

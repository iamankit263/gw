import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796930200000 implements MigrationInterface {
    name = 'Migration1796930200000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "dash_core"."segments" (
            "id" BIGINT NOT NULL,
            "name" VARCHAR(150) NOT NULL,
            "code" VARCHAR(50) NOT NULL,
            "is_active" BOOLEAN NOT NULL DEFAULT true,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT "PK_dash_core_segments" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_dash_core_segments_code" UNIQUE ("code")
        )`);
        await queryRunner.query(`CREATE TABLE "dash_core"."divisions" (
            "id" BIGINT NOT NULL,
            "segment_id" BIGINT NOT NULL,
            "name" VARCHAR(150) NOT NULL,
            "code" VARCHAR(50) NOT NULL,
            "is_active" BOOLEAN NOT NULL DEFAULT true,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT "PK_dash_core_divisions" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_dash_core_divisions_code" UNIQUE ("code"),
            CONSTRAINT "FK_dash_core_divisions_segment_id" FOREIGN KEY ("segment_id") REFERENCES "dash_core"."segments"("id")
        )`);
        await queryRunner.query(`
            INSERT INTO "dash_core"."segments" ("id", "name", "code")
            VALUES (1, 'Property Management', 'PROPERTY_MANAGEMENT'), (2, 'Services', 'SERVICES')
            ON CONFLICT ("code") DO NOTHING
        `);
        await queryRunner.query(`
            INSERT INTO "dash_core"."divisions" ("id", "segment_id", "name", "code")
            VALUES (1, 1, 'Corporate', 'CORPORATE'), (2, 1, 'Franchise', 'FRANCHISE')
            ON CONFLICT ("code") DO NOTHING
        `);

        // legal_entities.segment_id/division_id were created as uuid placeholders before segments/divisions existed; fix to bigint + real FKs.
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" DROP COLUMN "segment_id"`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" DROP COLUMN "division_id"`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ADD COLUMN "segment_id" BIGINT`);
        await queryRunner.query(`UPDATE "dash_core"."legal_entities" SET "segment_id" = 1`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ALTER COLUMN "segment_id" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ADD COLUMN "division_id" BIGINT`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ADD CONSTRAINT "FK_dash_core_legal_entities_segment_id" FOREIGN KEY ("segment_id") REFERENCES "dash_core"."segments"("id")`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ADD CONSTRAINT "FK_dash_core_legal_entities_division_id" FOREIGN KEY ("division_id") REFERENCES "dash_core"."divisions"("id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" DROP CONSTRAINT "FK_dash_core_legal_entities_division_id"`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" DROP CONSTRAINT "FK_dash_core_legal_entities_segment_id"`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" DROP COLUMN "division_id"`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" DROP COLUMN "segment_id"`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ADD COLUMN "segment_id" uuid`);
        await queryRunner.query(`ALTER TABLE "dash_core"."legal_entities" ADD COLUMN "division_id" uuid`);
        await queryRunner.query(`DROP TABLE "dash_core"."divisions"`);
        await queryRunner.query(`DROP TABLE "dash_core"."segments"`);
    }

}

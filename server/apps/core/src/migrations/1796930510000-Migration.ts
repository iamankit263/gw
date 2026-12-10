import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796930510000 implements MigrationInterface {
    name = 'Migration1796930510000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            INSERT INTO "dash_core"."features" ("code", "name", "route", "display_order", "is_system_level", "is_active")
            SELECT 'franchise-setup', 'Franchise Setup', '/organization-setup/locations', 30, false, true
            WHERE NOT EXISTS (SELECT 1 FROM "dash_core"."features" WHERE "code" = 'franchise-setup')
        `);
        await queryRunner.query(`
            INSERT INTO "dash_core"."role_permission_configs" ("role_id", "feature_key", "can_view", "can_create", "can_edit", "can_delete")
            SELECT r."id", 'franchise-setup', true, true, true, true
            FROM "dash_core"."roles" r
            ON CONFLICT ("role_id", "feature_key") DO NOTHING
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "dash_core"."role_permission_configs" WHERE "feature_key" = 'franchise-setup'`);
        await queryRunner.query(`DELETE FROM "dash_core"."features" WHERE "code" = 'franchise-setup'`);
    }

}

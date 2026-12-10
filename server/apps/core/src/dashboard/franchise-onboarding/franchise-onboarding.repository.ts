import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import type { UpdateFranchiseOnboardingAgreementDto } from '@app/common';
import { seedFirstVersions } from '../franchise-config/franchise-config.repository.js';

const draftColumns = `
  d."id", d."location_id" AS "locationId", d."signed_date"::text AS "signedDate",
  d."go_live_date"::text AS "goLiveDate", d."territory_tier" AS "territoryTier",
  d."franchise_status" AS "franchiseStatus",
  d."rates_setup_id" AS "ratesSetupId", d."gs_setup_id" AS "guestServiceSetupId",
  d."created_at" AS "createdAt", d."updated_at" AS "updatedAt"
`;

function notFound(message = 'Onboarding draft or location not found'): RpcException {
  return new RpcException({ status: 404, code: 'NOT_FOUND', message });
}

type DraftForCompletion = {
  id: string;
  locationId: string;
  signedDate: string | null;
  goLiveDate: string | null;
  territoryTier: string | null;
  franchiseStatus: string | null;
  ratesSetupId: string | null;
  guestServiceSetupId: string | null;
  franchiseId: string | null;
};

@Injectable()
export class FranchiseOnboardingRepository {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  async list(organizationId: string) {
    return this.database.query(
      `SELECT ${draftColumns} FROM "dash_core"."franchise_onboarding_drafts" d
       JOIN "dash_core"."locations" l ON l."id" = d."location_id"
       JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE le."organization_id" = $1 ORDER BY d."updated_at" DESC`,
      [organizationId],
    );
  }

  async create(locationId: string, organizationId: string) {
    try {
      const rows: unknown[] = await this.database.query(
        `INSERT INTO "dash_core"."franchise_onboarding_drafts" AS d ("location_id")
         SELECT l."id" FROM "dash_core"."locations" l
         JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
         WHERE l."id" = $1 AND le."organization_id" = $2
         RETURNING ${draftColumns}`,
        [locationId, organizationId],
      );
      if (!rows[0]) throw notFound();
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new RpcException({ status: 409, code: 'ONBOARDING_EXISTS', message: 'An onboarding draft already exists for this location.' });
      throw error;
    }
  }

  async saveAgreement(id: string, organizationId: string, input: UpdateFranchiseOnboardingAgreementDto) {
    const [rows]: [unknown[], number] = await this.database.query(
      `UPDATE "dash_core"."franchise_onboarding_drafts" d
       SET "signed_date" = $3, "go_live_date" = $4, "territory_tier" = $5, "franchise_status" = $6, "updated_at" = now()
       FROM "dash_core"."locations" l JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE d."id" = $1 AND d."location_id" = l."id" AND le."organization_id" = $2
       RETURNING ${draftColumns}`,
      [id, organizationId, input.signedDate, input.goLiveDate ?? null, input.territoryTier ?? null, input.franchiseStatus ?? null],
    );
    if (!rows[0]) throw notFound();
    return rows[0];
  }

  /** Step 3: remembers which default setups will seed the first versions of this location's settings. */
  async saveConfiguration(id: string, organizationId: string, input: { ratesSetupId: string; guestServiceSetupId: string }) {
    const [rows]: [unknown[], number] = await this.database.query(
      `UPDATE "dash_core"."franchise_onboarding_drafts" d
       SET "rates_setup_id" = $3, "gs_setup_id" = $4, "updated_at" = now()
       FROM "dash_core"."locations" l JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
       WHERE d."id" = $1 AND d."location_id" = l."id" AND le."organization_id" = $2
         AND EXISTS (SELECT 1 FROM "dash_core"."config_default_setup" s WHERE s."id" = $3 AND s."organization_id" = $2 AND s."config_type" = 'rates')
         AND EXISTS (SELECT 1 FROM "dash_core"."config_default_setup" s WHERE s."id" = $4 AND s."organization_id" = $2 AND s."config_type" = 'guest_service_fee')
       RETURNING ${draftColumns}`,
      [id, organizationId, input.ratesSetupId, input.guestServiceSetupId],
    );
    if (!rows[0]) throw notFound('Onboarding draft or default setup not found');
    return rows[0];
  }

  /**
   * Finishes onboarding in one transaction: copies the agreement onto the location, seeds the
   * first version of every setting from the chosen setups (start date = FA signed date) and
   * removes the draft.
   */
  async complete(
    id: string,
    organizationId: string,
    actor: string,
  ): Promise<{ locationId: string; franchiseId: string; seeded: { trustCreated: boolean; rateCreated: boolean; gsCreated: boolean; gmfCreated: boolean; gmfSkipped: 'no_active_sources' | null } }> {
    return this.database.transaction(async (manager: EntityManager) => {
      const drafts: DraftForCompletion[] = await manager.query(
        `SELECT d."id", d."location_id" AS "locationId", d."signed_date"::text AS "signedDate",
                d."go_live_date"::text AS "goLiveDate", d."territory_tier" AS "territoryTier",
                d."franchise_status" AS "franchiseStatus",
                d."rates_setup_id" AS "ratesSetupId", d."gs_setup_id" AS "guestServiceSetupId",
                l."franchise_id" AS "franchiseId"
         FROM "dash_core"."franchise_onboarding_drafts" d
         JOIN "dash_core"."locations" l ON l."id" = d."location_id"
         JOIN "dash_core"."legal_entities" le ON le."id" = l."legal_entity_id"
         WHERE d."id" = $1 AND le."organization_id" = $2
         FOR UPDATE OF d, l`,
        [id, organizationId],
      );
      const draft = drafts[0];
      if (!draft) throw notFound();
      if (!draft.signedDate) throw new RpcException({ status: 409, code: 'ONBOARDING_INCOMPLETE', message: 'Enter the FA signed date before completing onboarding.' });
      if (!draft.ratesSetupId || !draft.guestServiceSetupId) {
        throw new RpcException({ status: 409, code: 'ONBOARDING_INCOMPLETE', message: 'Choose a Rates setup and a Guest Service Fee setup before completing onboarding.' });
      }

      let franchiseId = draft.franchiseId;
      if (!franchiseId) {
        const created: { id: string }[] = await manager.query('INSERT INTO "dash_core"."franchise_configuration_master" DEFAULT VALUES RETURNING "id"');
        if (!created[0]?.id) throw new Error('Database did not return the created config record');
        franchiseId = created[0].id;
      }
      await manager.query(
        `UPDATE "dash_core"."locations"
         SET "franchise_id" = $2, "fa_signed_date" = $3,
             "go_live_date" = COALESCE($4::date, "go_live_date"),
             "territory_tier" = COALESCE($5::varchar, "territory_tier"),
             "status" = COALESCE($6::varchar, "status"),
             "updated_at" = now()
         WHERE "id" = $1`,
        [draft.locationId, franchiseId, draft.signedDate, draft.goLiveDate, draft.territoryTier, draft.franchiseStatus],
      );
      const seeded = await seedFirstVersions(manager, {
        franchiseId,
        organizationId,
        startDate: draft.signedDate,
        ratesSetupId: draft.ratesSetupId,
        guestServiceSetupId: draft.guestServiceSetupId,
        actor,
      });
      await manager.query('DELETE FROM "dash_core"."franchise_onboarding_drafts" WHERE "id" = $1', [draft.id]);
      return { locationId: draft.locationId, franchiseId, seeded };
    });
  }

  async delete(id: string, organizationId: string): Promise<void> {
    const [rows]: [unknown[], number] = await this.database.query(
      `DELETE FROM "dash_core"."franchise_onboarding_drafts" d
       USING "dash_core"."locations" l, "dash_core"."legal_entities" le
       WHERE d."id" = $1 AND d."location_id" = l."id"
         AND l."legal_entity_id" = le."id" AND le."organization_id" = $2
       RETURNING d."id"`,
      [id, organizationId],
    );
    if (!rows[0]) throw notFound();
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505';
}

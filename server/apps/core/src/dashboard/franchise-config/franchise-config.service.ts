import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  RATE_TYPES,
  type CorpFranchise,
  type GmfVersionDto,
  type GuestServiceSetupDto,
  type GuestServiceVersionDto,
  type RatesSetupDto,
  type RateType,
  type RateVersionDto,
  type ReservationSourceDto,
  type TrustVersionDto,
} from '@app/common';
import { ConfigDefaultsRepository } from './config-defaults.repository.js';
import { FranchiseConfigRepository } from './franchise-config.repository.js';
import type { ConfigSetupType, GmfSourceRow, GuestServiceTerms } from './franchise-config.types.js';

@Injectable()
export class FranchiseConfigService {
  constructor(
    private readonly configs: FranchiseConfigRepository,
    private readonly defaults: ConfigDefaultsRepository,
  ) {}

  getRecord(franchiseId: string, organizationId: string) {
    return this.configs.getRecord(franchiseId, organizationId);
  }

  setCorpFranchise(franchiseId: string, organizationId: string, value: CorpFranchise) {
    return this.configs.setCorpFranchise(franchiseId, organizationId, value);
  }

  saveTrust(franchiseId: string, organizationId: string, configId: string | null, input: TrustVersionDto, actor: string) {
    return this.configs.saveTrust(franchiseId, organizationId, configId, { startDate: input.startDate, trustState: input.trustState, note: cleanNote(input.note) }, actor);
  }

  saveRate(franchiseId: string, organizationId: string, rateType: string, configId: string | null, input: RateVersionDto, actor: string) {
    const type = parseRateType(rateType);
    const chargedOn = input.chargedOn ?? null;
    if (type === 'admin_fee' && chargedOn) throw validationError('chargedOn', 'Admin Fee does not have a Charged On basis.');
    if (type !== 'admin_fee' && !chargedOn) throw validationError('chargedOn', 'Charged On is required (Net Revenue or Gross Revenue).');
    return this.configs.saveRate(franchiseId, organizationId, type, configId, { startDate: input.startDate, ratePct: input.ratePct, chargedOn, note: cleanNote(input.note) }, actor);
  }

  saveGuestService(franchiseId: string, organizationId: string, configId: string | null, input: GuestServiceVersionDto, actor: string) {
    return this.configs.saveGuestService(franchiseId, organizationId, configId, { startDate: input.startDate, note: cleanNote(input.note), ...normalizeGuestService(input) }, actor);
  }

  saveGmf(franchiseId: string, organizationId: string, configId: string | null, input: GmfVersionDto, actor: string) {
    return this.configs.saveGmf(franchiseId, organizationId, configId, { startDate: input.startDate, note: cleanNote(input.note), sources: normalizeGmfSources(input.sources) }, actor);
  }

  deleteTrust(franchiseId: string, organizationId: string, configId: string) {
    return this.configs.deleteVersion(franchiseId, organizationId, 'trust', configId);
  }

  deleteRate(franchiseId: string, organizationId: string, rateType: string, configId: string) {
    return this.configs.deleteVersion(franchiseId, organizationId, 'rate', configId, parseRateType(rateType));
  }

  deleteGuestService(franchiseId: string, organizationId: string, configId: string) {
    return this.configs.deleteVersion(franchiseId, organizationId, 'gs', configId);
  }

  deleteGmf(franchiseId: string, organizationId: string, configId: string) {
    return this.configs.deleteVersion(franchiseId, organizationId, 'gmf', configId);
  }

  gmfDefaults(franchiseId: string, organizationId: string) {
    return this.configs.gmfDefaults(franchiseId, organizationId);
  }

  reservationSources() {
    return this.configs.reservationSources();
  }

  listReservationSourceMaster() {
    return this.configs.listMaster();
  }

  saveReservationSource(id: string | null, input: ReservationSourceDto) {
    return this.configs.saveMaster(id, { ...input, source: input.source.trim() });
  }

  listSetups(organizationId: string, configType?: ConfigSetupType) {
    return this.defaults.list(organizationId, configType);
  }

  saveRatesSetup(organizationId: string, setupId: string | null, input: RatesSetupDto, actor: string) {
    return this.defaults.saveRates(
      organizationId,
      setupId,
      {
        name: input.name,
        isDefault: input.isDefault === true,
        trustState: input.trustState,
        royaltyPct: input.royaltyPct,
        royaltyChargedOn: input.royaltyChargedOn,
        brandFundPct: input.brandFundPct,
        brandFundChargedOn: input.brandFundChargedOn,
        adminFeePct: input.adminFeePct,
      },
      actor,
    );
  }

  saveGuestServiceSetup(organizationId: string, setupId: string | null, input: GuestServiceSetupDto, actor: string) {
    return this.defaults.saveGuestService(organizationId, setupId, { name: input.name, isDefault: input.isDefault === true, ...normalizeGuestService(input) }, actor);
  }

  setDefaultSetup(organizationId: string, setupId: string, actor: string) {
    return this.defaults.setDefault(organizationId, setupId, actor);
  }
}

export function parseRateType(value: string): RateType {
  if (!RATE_TYPES.includes(value as RateType)) {
    throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Rate type not found' });
  }
  return value as RateType;
}

export function normalizeGuestService(input: { enrolled: boolean; perReservationFee?: number | null; flatFee?: number | null; sources?: string[] }): GuestServiceTerms {
  if (input.enrolled) {
    if (input.perReservationFee === null || input.perReservationFee === undefined) {
      throw validationError('perReservationFee', 'Per Reservation Amount is required when enrolled.');
    }
    return { enrolled: true, perReservationFee: input.perReservationFee, flatFee: null, sources: uniqueSources(input.sources ?? []) };
  }
  if (input.flatFee === null || input.flatFee === undefined) {
    throw validationError('flatFee', 'Fixed Rate is required when not enrolled.');
  }
  return { enrolled: false, perReservationFee: null, flatFee: input.flatFee, sources: [] };
}

export function normalizeGmfSources(sources: GmfSourceRow[]): GmfSourceRow[] {
  const seen = new Set<string>();
  return sources.map((row) => {
    const source = row.source.trim();
    const key = source.toLowerCase();
    if (seen.has(key)) throw validationError('sources', `Source "${source}" is listed more than once.`);
    seen.add(key);
    return { source, otaCommissionPct: row.otaCommissionPct, merchantFeePct: row.merchantFeePct, commissionChargedOn: row.commissionChargedOn };
  });
}

function uniqueSources(sources: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of sources) {
    const source = raw.trim();
    const key = source.toLowerCase();
    if (!source || seen.has(key)) continue;
    seen.add(key);
    result.push(source);
  }
  return result;
}

function cleanNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim();
  return trimmed ? trimmed : null;
}

function validationError(field: string, message: string): RpcException {
  return new RpcException({ status: 400, code: 'VALIDATION_ERROR', message, details: [{ field, message }] });
}

import type { CommissionChargedOn, CorpFranchise, RateChargedOn, RateType } from '@app/common';

export type ConfigKind = 'trust' | 'rate' | 'gs' | 'gmf';

export type VersionBase = {
  id: string;
  startDate: string;
  note: string | null;
  isCurrent: boolean;
  isScheduled: boolean;
  versionNumber: number;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string;
  updatedBy: string | null;
};

export type TrustVersion = VersionBase & { trustState: boolean };
export type RateVersion = VersionBase & { rateType: RateType; ratePct: number; chargedOn: RateChargedOn | null };
export type GuestServiceVersion = VersionBase & { enrolled: boolean; perReservationFee: number | null; flatFee: number | null; sources: string[] };
export type GmfSourceRow = { source: string; otaCommissionPct: number; merchantFeePct: number; commissionChargedOn: CommissionChargedOn };
export type GmfVersion = VersionBase & { sources: GmfSourceRow[] };

export type FranchiseConfigRecord = {
  id: string;
  locationId: string;
  faSignedDate: string | null;
  corpFranchise: CorpFranchise | null;
  trustConfig: TrustVersion[];
  rateConfig: { royalty: RateVersion[]; brandFund: RateVersion[]; adminFee: RateVersion[] };
  gsConfig: GuestServiceVersion[];
  gmfConfig: GmfVersion[];
};

export type ReservationSourceRecord = ReservationSource & { id: string; isActive: boolean; updatedAt: string };
export type ReservationSourceInput = ReservationSource & { isActive: boolean };
export type ReservationSource = { source: string; otaFee: number; merchFee: number; otaFeeChargedOn: CommissionChargedOn };

type VersionInput = { startDate: string; note: string | null };
export type TrustVersionInput = VersionInput & { trustState: boolean };
export type RateVersionInput = VersionInput & { ratePct: number; chargedOn: RateChargedOn | null };
export type GuestServiceTerms = { enrolled: boolean; perReservationFee: number | null; flatFee: number | null; sources: string[] };
export type GuestServiceVersionInput = VersionInput & GuestServiceTerms;
export type GmfVersionInput = VersionInput & { sources: GmfSourceRow[] };

export type ConfigSetupType = 'rates' | 'guest_service_fee';

type SetupBase = { id: string; name: string; isDefault: boolean; createdAt: string; createdBy: string | null; updatedAt: string; updatedBy: string | null };

export type RatesTerms = {
  trustState: boolean;
  royaltyPct: number;
  royaltyChargedOn: RateChargedOn;
  brandFundPct: number;
  brandFundChargedOn: RateChargedOn;
  adminFeePct: number;
};

export type RatesSetup = SetupBase & RatesTerms & { configType: 'rates' };
export type GuestServiceSetup = SetupBase & GuestServiceTerms & { configType: 'guest_service_fee' };
export type ConfigSetup = RatesSetup | GuestServiceSetup;

export type RatesSetupInput = RatesTerms & { name: string; isDefault: boolean };
export type GuestServiceSetupInput = GuestServiceTerms & { name: string; isDefault: boolean };

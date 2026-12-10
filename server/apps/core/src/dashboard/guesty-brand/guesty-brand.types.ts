import type { AutoPopulateField } from '@app/common';

export type BrandDetails = Partial<Record<AutoPopulateField, string>> & { email?: string; phone?: string };

export type BrandRecord = {
  id: string;
  accountId: string;
  accountName: string | null;
  accountExternalId: string | null;
  name: string;
  externalId: string | null;
  isDefault: boolean;
  details: BrandDetails;
  mappedLocationId: string | null;
  mappedLocationName: string | null;
  mappedLocationCode: string | null;
};

export type OverviewLocation = { id: string; name: string; code: string; isActive: boolean; accountId: string | null; brandCount: number };

export type AccountSummary = {
  id: string;
  externalId: string | null;
  name: string | null;
  brandCount: number;
  mappedBrandCount: number;
  locations: { id: string; name: string; code: string }[];
  defaultBrandId: string | null;
  defaultBrandName: string | null;
  defaultBrandUnmapped: boolean;
};

export type MappingOverview = { accounts: AccountSummary[]; brands: BrandRecord[]; locations: OverviewLocation[] };

export type LocationContext = { id: string; name: string; accountId: string | null; values: Record<AutoPopulateField, string | null> };

export type FieldSource = 'guesty' | 'user';

export type LocationBrandState = { brands: BrandRecord[]; defaultBrandWarning: string | null; fieldSources: Partial<Record<AutoPopulateField, FieldSource>> };

export type AutoPopulateRow = { field: AutoPopulateField; current: string | null; guesty: string | null; status: 'empty' | 'same' | 'differs' | 'unavailable'; source: FieldSource | null };

export type AutoPopulateProposal = { brandId: string; brandName: string; rows: AutoPopulateRow[] };

export type MapBrandResult = { filled: AutoPopulateField[]; conflicts: AutoPopulateField[] };

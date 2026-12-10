import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { autoPopulateFields, type AutoPopulateField } from '@app/common';
import { GuestyBrandRepository } from './guesty-brand.repository.js';
import type { AccountSummary, AutoPopulateProposal, AutoPopulateRow, BrandRecord, FieldSource, LocationBrandState, LocationContext, MapBrandResult, MappingOverview } from './guesty-brand.types.js';

export type Actor = { id: string; name: string };

/**
 * Brand mapping rules (brands come from the existing account_brands table):
 *  R1 several locations may use brands of one account
 *  R2 a brand maps to at most one location (primary key on the mapping)
 *  R3 a location may hold many brands
 *  R4 an account's default brand must be mapped to a location: a warning is shown until it is, and it cannot be unmapped
 *  R5 all brands of one location come from the same account (checked here and by a database trigger)
 */
@Injectable()
export class GuestyBrandService {
  constructor(private readonly repository: GuestyBrandRepository) {}

  async overview(organizationId: string): Promise<MappingOverview> {
    const [brands, locations, emptyAccounts] = await Promise.all([this.repository.listBrands(), this.repository.listLocations(organizationId), this.repository.accountsWithoutBrands()]);
    const visible = new Set(locations.map((location) => location.id));
    const safeBrands = brands.map((brand) =>
      brand.mappedLocationId && !visible.has(brand.mappedLocationId) ? { ...brand, mappedLocationName: 'Another organization', mappedLocationCode: null } : brand,
    );

    const accounts = new Map<string, AccountSummary>();
    for (const brand of safeBrands) {
      const summary = accounts.get(brand.accountId) ?? {
        id: brand.accountId,
        externalId: brand.accountExternalId,
        name: brand.accountName,
        brandCount: 0,
        mappedBrandCount: 0,
        locations: [],
        defaultBrandId: null,
        defaultBrandName: null,
        defaultBrandUnmapped: false,
      };
      summary.brandCount += 1;
      if (brand.mappedLocationId) {
        summary.mappedBrandCount += 1;
        if (visible.has(brand.mappedLocationId) && !summary.locations.some((location) => location.id === brand.mappedLocationId)) {
          summary.locations.push({ id: brand.mappedLocationId, name: brand.mappedLocationName ?? '', code: brand.mappedLocationCode ?? '' });
        }
      }
      if (brand.isDefault) {
        summary.defaultBrandId = brand.id;
        summary.defaultBrandName = brand.name;
        summary.defaultBrandUnmapped = !brand.mappedLocationId;
      }
      accounts.set(brand.accountId, summary);
    }
    for (const account of emptyAccounts) {
      if (!accounts.has(account.id)) {
        accounts.set(account.id, { ...account, brandCount: 0, mappedBrandCount: 0, locations: [], defaultBrandId: null, defaultBrandName: null, defaultBrandUnmapped: false });
      }
    }
    return { accounts: [...accounts.values()], brands: safeBrands, locations };
  }

  async locationState(locationId: string, organizationId: string): Promise<LocationBrandState> {
    await this.context(locationId, organizationId);
    const [brands, fieldSources] = await Promise.all([this.repository.mappedBrands(locationId), this.repository.fieldSources(locationId)]);
    const unmappedDefault = brands.length > 0 ? (await this.repository.listBrands()).find((brand) => brand.isDefault && brand.accountId === brands[0].accountId && !brand.mappedLocationId) : undefined;
    return {
      brands,
      fieldSources,
      defaultBrandWarning: unmappedDefault ? `The default brand "${unmappedDefault.name}" of this account is not mapped to any location yet.` : null,
    };
  }

  async map(brandId: string, locationId: string, organizationId: string, actor: Actor): Promise<MapBrandResult> {
    const location = await this.context(locationId, organizationId);
    const brand = await this.brand(brandId);
    if (brand.mappedLocationId === locationId) return { filled: [], conflicts: [] };
    if (brand.mappedLocationId) {
      throw new RpcException({ status: 409, code: 'BRAND_ALREADY_MAPPED', message: `"${brand.name}" is already mapped to ${brand.mappedLocationName ?? 'another location'}. Move it instead.` });
    }
    this.assertSameAccount(location, brand);
    const hadBrands = (await this.repository.mappedBrandCount(locationId)) > 0;
    await this.repository.mapBrand(brandId, locationId, actor.name);
    await this.repository.writeAudit(actor.id, 'MAP', locationId, null, { brandId, brandName: brand.name });

    if (hadBrands) return { filled: [], conflicts: [] };
    const rows = this.rows(location, brand, {});
    const toFill = rows.filter((row) => row.status === 'empty');
    const filled = toFill.map((row) => row.field);
    await this.repository.applyBrandValues(locationId, brandId, Object.fromEntries(toFill.map((row) => [row.field, row.guesty as string])));
    if (filled.length > 0) await this.repository.writeAudit(actor.id, 'AUTOPOPULATE', locationId, null, { brandId, fields: filled });
    return { filled, conflicts: rows.filter((row) => row.status === 'differs').map((row) => row.field) };
  }

  async move(brandId: string, toLocationId: string, organizationId: string, actor: Actor): Promise<void> {
    const target = await this.context(toLocationId, organizationId);
    const brand = await this.brand(brandId);
    if (!brand.mappedLocationId) throw new RpcException({ status: 409, code: 'NOT_MAPPED', message: 'Map the brand to a location before moving it' });
    if (brand.mappedLocationId === toLocationId) return;
    this.assertSameAccount(target, brand);
    await this.repository.moveBrand(brandId, toLocationId, actor.name);
    await this.repository.writeAudit(actor.id, 'MOVE', toLocationId, { locationId: brand.mappedLocationId, brandId }, { locationId: toLocationId, brandId });
  }

  async unmap(brandId: string, organizationId: string, actor: Actor): Promise<void> {
    const brand = await this.brand(brandId);
    if (!brand.mappedLocationId) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'This brand is not mapped to a location' });
    await this.context(brand.mappedLocationId, organizationId);
    if (brand.isDefault) {
      throw new RpcException({ status: 409, code: 'DEFAULT_BRAND_REQUIRED', message: `"${brand.name}" is the account's default brand. Move it to another location instead of removing it.` });
    }
    await this.repository.unmapBrand(brandId);
    await this.repository.writeAudit(actor.id, 'UNMAP', brand.mappedLocationId, { brandId, brandName: brand.name }, null);
  }

  async setDefault(brandId: string, actor: Actor): Promise<void> {
    const brand = await this.brand(brandId);
    await this.repository.setDefaultBrand(brand.accountId, brandId, actor.name);
    await this.repository.writeAudit(actor.id, 'SET_DEFAULT', brand.mappedLocationId ?? brand.accountId, null, { brandId, brandName: brand.name, accountId: brand.accountId });
  }

  async proposal(locationId: string, brandId: string | undefined, organizationId: string): Promise<AutoPopulateProposal> {
    const location = await this.context(locationId, organizationId);
    const mapped = await this.repository.mappedBrands(locationId);
    const brand = brandId ? mapped.find((item) => item.id === brandId) : mapped[0];
    if (!brand) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Map a brand to this location first' });
    return { brandId: brand.id, brandName: brand.name, rows: this.rows(location, brand, await this.repository.fieldSources(locationId)) };
  }

  async applyAutoPopulate(locationId: string, brandId: string, fields: AutoPopulateField[], organizationId: string, actor: Actor): Promise<AutoPopulateProposal> {
    const location = await this.context(locationId, organizationId);
    const brand = (await this.repository.mappedBrands(locationId)).find((item) => item.id === brandId);
    if (!brand) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'This brand is not mapped to this location' });
    const values: Partial<Record<AutoPopulateField, string>> = {};
    for (const field of new Set(fields)) {
      const value = brand.details[field];
      if (value) values[field] = value;
    }
    if (Object.keys(values).length === 0) throw new RpcException({ status: 400, code: 'VALIDATION_ERROR', message: 'None of the selected fields has a value on the brand' });
    await this.repository.applyBrandValues(locationId, brandId, values);
    await this.repository.writeAudit(actor.id, 'AUTOPOPULATE', locationId, Object.fromEntries(Object.keys(values).map((field) => [field, location.values[field as AutoPopulateField]])), values);
    return this.proposal(locationId, brandId, organizationId);
  }

  private async context(locationId: string, organizationId: string): Promise<LocationContext> {
    const location = await this.repository.locationContext(locationId, organizationId);
    if (!location) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: `Location #${locationId} not found` });
    return location;
  }

  private async brand(brandId: string): Promise<BrandRecord> {
    const brand = await this.repository.findBrand(brandId);
    if (!brand) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: 'Brand not found' });
    return brand;
  }

  private assertSameAccount(location: LocationContext, brand: BrandRecord): void {
    if (location.accountId && location.accountId !== brand.accountId) {
      throw new RpcException({ status: 400, code: 'BRAND_ACCOUNT_MISMATCH', message: `${location.name} already uses brands from a different account. A location can only hold brands from one account.` });
    }
  }

  private rows(location: LocationContext, brand: BrandRecord, sources: Partial<Record<AutoPopulateField, FieldSource>>): AutoPopulateRow[] {
    return autoPopulateFields.map((field) => {
      const current = location.values[field]?.trim() || null;
      const guesty = brand.details[field]?.trim() || null;
      const status = !guesty ? 'unavailable' : !current ? 'empty' : current === guesty ? 'same' : 'differs';
      return { field, current, guesty, status, source: sources[field] ?? null };
    });
  }
}

import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export const RATE_TYPES = ['royalty', 'brand_fund', 'admin_fee'] as const;
export type RateType = (typeof RATE_TYPES)[number];
export const RATE_CHARGED_ON = ['net_revenue', 'gross_revenue'] as const;
export type RateChargedOn = (typeof RATE_CHARGED_ON)[number];
export const COMMISSION_CHARGED_ON = ['sub_total', 'total_charges'] as const;
export type CommissionChargedOn = (typeof COMMISSION_CHARGED_ON)[number];
export const CORP_FRANCHISE = ['Corporate', 'Franchise'] as const;
export type CorpFranchise = (typeof CORP_FRANCHISE)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimEach = ({ value }: { value: unknown }) => (Array.isArray(value) ? value.map((item: unknown) => (typeof item === 'string' ? item.trim() : item)) : value);

class VersionDto {
  @ApiProperty() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) note?: string | null;
}

export class UpdateCorpFranchiseDto {
  @ApiProperty({ enum: CORP_FRANCHISE }) @IsIn(CORP_FRANCHISE) corpFranchise!: CorpFranchise;
}

export class TrustVersionDto extends VersionDto {
  @ApiProperty() @IsBoolean() trustState!: boolean;
}

export class RateVersionDto extends VersionDto {
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) ratePct!: number;
  @ApiProperty({ required: false, enum: RATE_CHARGED_ON, nullable: true }) @IsOptional() @IsIn(RATE_CHARGED_ON) chargedOn?: RateChargedOn | null;
}

export class GuestServiceVersionDto extends VersionDto {
  @ApiProperty() @IsBoolean() enrolled!: boolean;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9999999999) perReservationFee?: number | null;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9999999999) flatFee?: number | null;
  @ApiProperty({ required: false, type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @Transform(trimEach) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(30, { each: true })
  sources?: string[];
}

export class GmfSourceDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1) @MaxLength(30) source!: string;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) otaCommissionPct!: number;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) merchantFeePct!: number;
  @ApiProperty({ enum: COMMISSION_CHARGED_ON }) @IsIn(COMMISSION_CHARGED_ON) commissionChargedOn!: CommissionChargedOn;
}

export class ReservationSourceDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1) @MaxLength(30) source!: string;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) otaFee!: number;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) merchFee!: number;
  @ApiProperty({ enum: COMMISSION_CHARGED_ON }) @IsIn(COMMISSION_CHARGED_ON) otaFeeChargedOn!: CommissionChargedOn;
  @ApiProperty() @IsBoolean() isActive!: boolean;
}

export class GmfVersionDto extends VersionDto {
  @ApiProperty({ type: [GmfSourceDto] }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => GmfSourceDto) sources!: GmfSourceDto[];
}

class SetupDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isDefault?: boolean;
}

export class RatesSetupDto extends SetupDto {
  @ApiProperty() @IsBoolean() trustState!: boolean;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) royaltyPct!: number;
  @ApiProperty({ enum: RATE_CHARGED_ON }) @IsIn(RATE_CHARGED_ON) royaltyChargedOn!: RateChargedOn;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) brandFundPct!: number;
  @ApiProperty({ enum: RATE_CHARGED_ON }) @IsIn(RATE_CHARGED_ON) brandFundChargedOn!: RateChargedOn;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) @Max(1) adminFeePct!: number;
}

export class GuestServiceSetupDto extends SetupDto {
  @ApiProperty() @IsBoolean() enrolled!: boolean;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9999999999) perReservationFee?: number | null;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9999999999) flatFee?: number | null;
  @ApiProperty({ required: false, type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @Transform(trimEach) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(30, { each: true })
  sources?: string[];
}

export class SaveOnboardingConfigurationDto {
  @ApiProperty() @IsUUID() ratesSetupId!: string;
  @ApiProperty() @IsUUID() guestServiceSetupId!: string;
}

export class CreateFranchiseOnboardingDraftDto {
  @ApiProperty() @IsUUID() locationId!: string;
}

export class UpdateFranchiseOnboardingAgreementDto {
  @ApiProperty() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) signedDate!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) goLiveDate?: string | null;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) territoryTier?: string | null;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) franchiseStatus?: string | null;
}

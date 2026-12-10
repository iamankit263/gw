import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

export const autoPopulateFields = ['address', 'city', 'state', 'country', 'postalCode'] as const;
export type AutoPopulateField = (typeof autoPopulateFields)[number];

/** account_brands.id may be numeric or a UUID depending on how the extraction table was created. */
export const brandIdPattern = /^[A-Za-z0-9-]{1,100}$/;

export class BrandLocationDto {
  @ApiProperty() @IsUUID() locationId!: string;
}

export class ApplyAutoPopulateDto {
  @ApiProperty() @Matches(brandIdPattern) brandId!: string;
  @ApiProperty({ type: [String], enum: autoPopulateFields }) @IsArray() @ArrayMinSize(1) @IsIn(autoPopulateFields, { each: true }) fields!: AutoPopulateField[];
}

export class ProposalQueryDto {
  @ApiProperty({ required: false }) @IsOptional() @Matches(brandIdPattern) brandId?: string;
}

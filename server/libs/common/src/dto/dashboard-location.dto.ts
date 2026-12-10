import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function OptionalString(maxLength: number): PropertyDecorator {
  return (target, propertyKey) => {
    ApiProperty({ required: false, nullable: true })(target as object, propertyKey);
    Transform(trimString)(target, propertyKey);
    IsOptional()(target, propertyKey);
    IsString()(target, propertyKey);
    MaxLength(maxLength)(target, propertyKey);
  };
}

function OptionalSecret(maxLength: number): PropertyDecorator {
  return (target, propertyKey) => {
    ApiProperty({ required: false, nullable: true })(target as object, propertyKey);
    IsOptional()(target, propertyKey);
    IsString()(target, propertyKey);
    MaxLength(maxLength)(target, propertyKey);
  };
}

function OptionalDate(): PropertyDecorator {
  return (target, propertyKey) => {
    ApiProperty({ required: false, nullable: true })(target as object, propertyKey);
    IsOptional()(target, propertyKey);
    IsDateString({ strict: true })(target, propertyKey);
    Matches(/^\d{4}-\d{2}-\d{2}$/)(target, propertyKey);
  };
}

export class CreateLocationDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(150) name!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) code!: string;
  @OptionalString(255) address?: string | null;
  @OptionalString(100) city?: string | null;
  @OptionalString(100) state?: string | null;
  @OptionalString(100) country?: string | null;
  @OptionalString(20) postalCode?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsInt() @Min(0) roomCount?: number;
  @OptionalString(150) managerName?: string | null;
  @OptionalString(100) status?: string | null;
  @OptionalString(100) territoryTier?: string | null;
  @OptionalDate() faSignedDate?: string | null;
  @OptionalDate() goLiveDate?: string | null;
  @OptionalString(150) accountName?: string | null;
  @OptionalString(255) clientId?: string | null;
  @OptionalSecret(4096) clientSecret?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
}

export class UpdateLocationDto {
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsUUID() legalEntityId?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(150) name?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) code?: string;
  @OptionalString(255) address?: string | null;
  @OptionalString(100) city?: string | null;
  @OptionalString(100) state?: string | null;
  @OptionalString(100) country?: string | null;
  @OptionalString(20) postalCode?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsInt() @Min(0) roomCount?: number;
  @OptionalString(150) managerName?: string | null;
  @OptionalString(100) status?: string | null;
  @OptionalString(100) territoryTier?: string | null;
  @OptionalDate() faSignedDate?: string | null;
  @OptionalDate() goLiveDate?: string | null;
  @OptionalString(150) accountName?: string | null;
  @OptionalString(255) clientId?: string | null;
  @OptionalSecret(4096) clientSecret?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
}

export class LocationDto {
  @ApiProperty() id: string;
  @ApiProperty() legalEntityId: string;
  @ApiProperty() legalEntityName: string;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
  @ApiProperty({ nullable: true }) address: string | null;
  @ApiProperty({ nullable: true }) city: string | null;
  @ApiProperty({ nullable: true }) state: string | null;
  @ApiProperty({ nullable: true }) country: string | null;
  @ApiProperty({ nullable: true }) postalCode: string | null;
  @ApiProperty() roomCount: number;
  @ApiProperty({ nullable: true }) managerName: string | null;
  @ApiProperty({ required: false, nullable: true }) franchiseId?: string | null;
  @ApiProperty({ required: false, nullable: true }) status?: string | null;
  @ApiProperty({ required: false, nullable: true }) territoryTier?: string | null;
  @ApiProperty({ required: false, nullable: true }) faSignedDate?: string | null;
  @ApiProperty({ required: false, nullable: true }) goLiveDate?: string | null;
  @ApiProperty({ nullable: true }) accountName: string | null;
  @ApiProperty({ nullable: true }) clientId: string | null;
  @ApiProperty() hasClientSecret: boolean;
  @ApiProperty() isActive: boolean;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

export class SaveLocationProfileSectionDto {
  @ApiProperty() @IsString() @MaxLength(10000) notes!: string;
}

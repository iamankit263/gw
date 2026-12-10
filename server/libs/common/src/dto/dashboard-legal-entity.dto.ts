import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf, registerDecorator } from 'class-validator';

const MAX_POSTGRES_BIGINT = 9_223_372_036_854_775_807n;

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function IsPositiveBigint(): PropertyDecorator {
  return (target, propertyKey) =>
    registerDecorator({
      name: 'isPositiveBigint',
      target: target.constructor,
      propertyName: String(propertyKey),
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || value.length > 19) return false;
          return BigInt(value) <= MAX_POSTGRES_BIGINT;
        },
        defaultMessage: (): string => 'must be a positive PostgreSQL BIGINT',
      },
    });
}

export class CreateLegalEntityDto {
  @ApiProperty() @IsUUID() organizationId!: string;
  @ApiProperty() @IsPositiveBigint() segmentId!: string;
  @ApiProperty({ required: false, nullable: true }) @ValidateIf((_o, v) => v !== undefined && v !== null) @IsPositiveBigint() divisionId?: string | null;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) code!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(255) legalName!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) entityType!: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
}

export class UpdateLegalEntityDto {
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsUUID() organizationId?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsPositiveBigint() segmentId?: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsPositiveBigint() divisionId?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) code?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(255) legalName?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) entityType?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
}

export class LegalEntityDto {
  @ApiProperty() id: string;
  @ApiProperty() organizationId: string;
  @ApiProperty() segmentId: string;
  @ApiProperty({ nullable: true }) divisionId: string | null;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
  @ApiProperty() legalName: string;
  @ApiProperty() entityType: string;
  @ApiProperty({ required: false, nullable: true }) state?: string | null;
  @ApiProperty({ required: false, nullable: true }) ownerGroup?: string | null;
  @ApiProperty() isActive: boolean;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

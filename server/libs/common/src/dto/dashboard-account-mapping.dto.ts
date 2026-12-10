import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';

const statuses = ['Mapped', 'Needs review', 'Unmapped'] as const;
type AccountMappingStatus = (typeof statuses)[number];

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateAccountMappingDto {
  @ApiProperty() @Transform(trimString) @IsUUID() locationId!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(150) sourceAccount!: string;
  @ApiProperty({ required: false, nullable: true }) @ValidateIf((_o, v) => v !== undefined && v !== null) @Transform(trimString) @IsString() @MaxLength(200) mappedGlAccount?: string | null;
  @ApiProperty({ enum: statuses }) @IsIn(statuses) status!: AccountMappingStatus;
}

export class UpdateAccountMappingDto {
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsUUID() locationId?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(150) sourceAccount?: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trimString) @IsString() @MaxLength(200) mappedGlAccount?: string | null;
  @ApiProperty({ required: false, enum: statuses }) @ValidateIf((_o, v) => v !== undefined) @IsIn(statuses) status?: AccountMappingStatus;
}

export class AccountMappingDto {
  @ApiProperty() id: string;
  @ApiProperty() organizationId: string;
  @ApiProperty() locationId: string;
  @ApiProperty() locationName: string;
  @ApiProperty() legalEntityName: string;
  @ApiProperty() sourceAccount: string;
  @ApiProperty({ nullable: true }) mappedGlAccount: string | null;
  @ApiProperty() status: string;
}

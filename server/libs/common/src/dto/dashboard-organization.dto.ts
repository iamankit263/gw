import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateOrganizationDto {
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(64) code!: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) status?: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trimString) @IsString() address?: string | null;
}

export class UpdateOrganizationDto {
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(64) code?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(50) status?: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trimString) @IsString() address?: string | null;
}

export class OrganizationDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty() status: string;
  @ApiProperty({ nullable: true }) address: string | null;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

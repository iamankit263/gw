import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateOwnerGroupDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID('4', { each: true }) legalEntityIds!: string[];
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(100) code!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trimString) @IsString() description?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
}

export class UpdateOwnerGroupDto {
  @ApiProperty({ required: false, type: [String] }) @IsOptional() @IsArray() @IsUUID('4', { each: true }) legalEntityIds?: string[];
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @Transform(trimString) @IsString() @MinLength(1) @MaxLength(100) code?: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @Transform(trimString) @IsString() description?: string | null;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() isActive?: boolean;
}

export class OwnerGroupDto {
  @ApiProperty() id: string;
  @ApiProperty({ type: [String] }) legalEntityIds: string[];
  @ApiProperty() name: string;
  @ApiProperty() code: string;
  @ApiProperty({ nullable: true }) description: string | null;
  @ApiProperty() isActive: boolean;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

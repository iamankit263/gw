import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsString, MaxLength, MinLength, ValidateIf, ValidateNested } from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateAuditConfigDto {
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) tableName!: string;
  @ApiProperty({ required: false }) @ValidateIf((_o, v) => v !== undefined) @IsBoolean() enabled?: boolean;
}

export class UpdateAuditConfigDto {
  @ApiProperty() @IsBoolean() enabled!: boolean;
}

export class AuditConfigFieldItemDto {
  @ApiProperty() @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) columnName!: string;
  @ApiProperty() @IsBoolean() enabled!: boolean;
}

export class UpsertAuditConfigFieldsDto {
  @ApiProperty({ type: [AuditConfigFieldItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => AuditConfigFieldItemDto)
  fields!: AuditConfigFieldItemDto[];
}

export class AuditConfigDto {
  @ApiProperty() id: string;
  @ApiProperty() tableName: string;
  @ApiProperty() enabled: boolean;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

export class AuditConfigFieldDto {
  @ApiProperty() id: string;
  @ApiProperty() auditConfigId: string;
  @ApiProperty() columnName: string;
  @ApiProperty() enabled: boolean;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

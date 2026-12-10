import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Min, MaxLength, MinLength } from 'class-validator';

export class RollupPaginationQueryDto {
  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === '') return 1;
    const num = Number(value);
    return Number.isNaN(num) || num < 1 ? 1 : Math.floor(num);
  })
  @IsInt() @Min(1) page: number = 1;

  @ApiProperty({ required: false, default: 5 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === '') return 5;
    const num = Number(value);
    return Number.isNaN(num) || num < 1 ? 5 : Math.floor(num);
  })
  @IsInt() @Min(1) limit: number = 5;

  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined))
  @IsString() search?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === true || value === 'true' || value === '1')
  @IsBoolean() all?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined))
  @IsString() filter?: string;
}

export class CreateSourceTypeDto {
  @ApiProperty() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MinLength(1) @MaxLength(40) name!: string;
}

export class UpdateSourceTypeDto {
  @ApiProperty() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MinLength(1) @MaxLength(40) name!: string;
}

export class ToggleSourceTypeDto {
  @ApiProperty() @IsBoolean() isActive!: boolean;
}

export class CreateRollupSourceDto {
  @ApiProperty() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MinLength(1) @MaxLength(30) name!: string;
  @ApiProperty() @IsString() @MaxLength(40) type!: string;
  @ApiProperty({ required: false }) @IsOptional() otaFee?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() feeBasis?: string;
  @ApiProperty({ required: false }) @IsOptional() merchantFee?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() useHostFee?: boolean;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsString() @MaxLength(50) track?: string | null;
}

export class UpdateRollupSourceDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(40) type?: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsString() @MaxLength(50) track?: string | null;
  @ApiProperty({ required: false }) @IsOptional() otaFee?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() feeBasis?: string;
  @ApiProperty({ required: false }) @IsOptional() merchantFee?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() useHostFee?: boolean;
}

export class CreateSourceMappingDto {
  @ApiProperty() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MinLength(1) @MaxLength(200) guestySource!: string;
  @ApiProperty() @IsString() sourceId!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() cashDays?: number | null;
}

export class UpdateSourceMappingDto {
  @ApiProperty() @IsString() sourceId!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() cashDays?: number | null;
}

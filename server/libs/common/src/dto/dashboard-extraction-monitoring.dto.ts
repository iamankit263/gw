import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const trimOrUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined);

export class GetExtractionRunsQueryDto {
  @ApiProperty({ required: false, default: 1 })
  @Transform(({ value }) => (value === undefined || value === null || value === '' ? 1 : Number.isNaN(Number(value)) ? 1 : Number(value)))
  @IsOptional() @IsInt() @Min(1) page: number = 1;

  @ApiProperty({ required: false, default: 20 })
  @Transform(({ value }) => (value === undefined || value === null || value === '' ? 20 : Number.isNaN(Number(value)) ? 20 : Number(value)))
  @IsOptional() @IsInt() @Min(1) @Max(100) limit: number = 20;

  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsString() @MaxLength(50) source?: string;
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsString() @MaxLength(255) entityName?: string;
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsString() @MaxLength(255) accountId?: string;

  @ApiProperty({ required: false, enum: ['SUCCESS', 'FAILED', 'PARTIAL_SUCCESS', 'RUNNING', 'PENDING'] })
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed.toUpperCase() : undefined;
  })
  @IsOptional() @IsString() @IsIn(['SUCCESS', 'FAILED', 'PARTIAL_SUCCESS', 'RUNNING', 'PENDING']) status?: string;

  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsDateString() startDate?: string;
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsDateString() endDate?: string;

  @ApiProperty({ required: false, default: 'start_time' })
  @Transform(({ value }) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : 'start_time'))
  @IsOptional() @IsIn(['start_time', 'duration_seconds', 'records_stored', 'account_id', 'entity_name', 'status']) sortBy: string = 'start_time';

  @ApiProperty({ required: false, default: 'DESC' })
  @Transform(({ value }) => (typeof value === 'string' && value.trim().toUpperCase() === 'ASC' ? 'ASC' : 'DESC'))
  @IsOptional() @IsIn(['ASC', 'DESC']) sortOrder: 'ASC' | 'DESC' = 'DESC';
}

export class GetDailySummaryQueryDto {
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsDateString() startDate?: string;
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsDateString() endDate?: string;
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsString() @MaxLength(50) source?: string;
  @ApiProperty({ required: false }) @Transform(trimOrUndefined) @IsOptional() @IsString() @MaxLength(255) entity?: string;
}

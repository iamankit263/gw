import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Min, MaxLength, ValidateNested } from 'class-validator';

export class CreateRoleDto {
  @ApiProperty() @IsString() @MaxLength(64) name!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @ApiProperty({ enum: ['PLATFORM', 'ENTITY'] }) @IsIn(['PLATFORM', 'ENTITY']) scopeType!: 'PLATFORM' | 'ENTITY';
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsUUID('4') legalEntityId?: string | null;
  @ApiProperty({ required: false, type: [String] }) @IsOptional() @ArrayMaxSize(5000) @IsArray() @IsUUID('4', { each: true }) locationIds?: string[];
}

export class UpdateRoleDto extends CreateRoleDto {}

export class CreateFeatureDto {
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsInt() @Min(1) parentId?: number | null;
  @ApiProperty() @IsString() @MaxLength(120) code!: string;
  @ApiProperty() @IsString() @MaxLength(150) name!: string;
  @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsString() @MaxLength(255) route?: string | null;
}

export class UpdateFeatureDto extends CreateFeatureDto {}

export class RolePermissionConfigDto {
  @ApiProperty() @IsString() @MaxLength(120) featureKey!: string;
  @ApiProperty() @IsBoolean() canView!: boolean;
  @ApiProperty() @IsBoolean() canCreate!: boolean;
  @ApiProperty() @IsBoolean() canEdit!: boolean;
  @ApiProperty() @IsBoolean() canDelete!: boolean;
}

export class UpdateRolePermissionsDto {
  @ApiProperty({ type: [RolePermissionConfigDto] })
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => RolePermissionConfigDto)
  permissions!: RolePermissionConfigDto[];
}

export class AuditLogQueryDto {
  @ApiProperty({ required: false }) @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(100) action?: string;
  @ApiProperty({ required: false }) @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(100) resourceType?: string;
  @ApiProperty({ required: false }) @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(150) resourceId?: string;
  @ApiProperty({ required: false, default: 1 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) page = 1;
  @ApiProperty({ required: false, default: 50 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) limit = 50;
}

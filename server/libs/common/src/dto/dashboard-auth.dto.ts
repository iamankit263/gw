import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsPositive, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class DashboardLoginDto {
  @ApiProperty() @IsEmail() @MaxLength(254) username: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(256) password: string;
}

export class DashboardNewPasswordDto {
  @ApiProperty() @IsEmail() @MaxLength(254) username: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(256) temporaryPassword: string;
  @ApiProperty() @IsString() @MinLength(12) @MaxLength(256) newPassword: string;
}

export class DashboardSignupDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @IsString() @MinLength(12) @MaxLength(256) password: string;
}

export class DashboardVerifyEmailDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' }) code: string;
}

export class DashboardEmailDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email: string;
}

export class DashboardResetPasswordDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' }) code: string;
  @ApiProperty() @IsString() @MinLength(12) @MaxLength(256) newPassword: string;
}

export class DashboardCreateUserDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) firstName: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) lastName: string;
  @ApiProperty() @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @IsInt() @IsPositive() roleId: number;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() legalEntityId?: string;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/) @MaxLength(8) preferredLanguage?: string | null;
}

export class DashboardUpdateUserDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(1) @MaxLength(100) firstName?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(1) @MaxLength(100) lastName?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @IsPositive() roleId?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() legalEntityId?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/) @MaxLength(8) preferredLanguage?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isActive?: boolean;
}

export class DashboardSsoCompleteDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2048) code: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(512) state: string;
}

export class DashboardPublicUserDto {
  @ApiProperty() id: string;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty() email: string;
}

export class DashboardSessionUserDto extends DashboardPublicUserDto {
  @ApiProperty({ nullable: true }) role: string | null;
  @ApiProperty() canManageUsers: boolean;
  @ApiProperty({ nullable: true }) legalEntityId: string | null;
}

export class DashboardAuthenticatedUserDto {
  @ApiProperty() oid: string;
  @ApiProperty() tid: string;
  @ApiProperty({ required: false }) name?: string;
  @ApiProperty({ required: false }) preferredUsername?: string;
  @ApiProperty({ type: [String] }) roles: string[];
  @ApiProperty({ type: [String] }) scopes: string[];
}

export class DashboardManagedUserDto {
  @ApiProperty() id: string;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty({ nullable: true }) email: string | null;
  @ApiProperty() roleId: number;
  @ApiProperty() role: string;
  @ApiProperty({ nullable: true }) legalEntityId: string | null;
  @ApiProperty({ nullable: true }) legalEntityName: string | null;
  @ApiProperty() isActive: boolean;
  @ApiProperty({ nullable: true }) cognitoId: string | null;
  @ApiProperty({ nullable: true }) preferredLanguage: string | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}

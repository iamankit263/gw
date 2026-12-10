import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsString() @MinLength(8) password: string;
}

export class LoginDto {
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsString() @MinLength(8) password: string;
}

export class UserDto {
  @ApiProperty() id: string;
  @ApiProperty() email: string;
}

export class AuthResultDto {
  @ApiProperty() accessToken: string;
  @ApiProperty() refreshToken: string;
}

export class RefreshTokenDto {
  @ApiProperty() @IsString() refreshToken: string;
}

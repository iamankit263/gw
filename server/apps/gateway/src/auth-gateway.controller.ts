import { Body, Controller, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { AUTH_PATTERNS, AuthResultDto, LoginDto, RefreshTokenDto, RegisterDto, UserDto } from '@app/common';

@ApiTags('auth')
@Controller('auth')
export class AuthGatewayController {
  constructor(@Inject('AUTH_SERVICE') private readonly authClient: ClientProxy) {}

  @Post('register')
  @ApiResponse({ status: 201, type: UserDto })
  register(@Body() dto: RegisterDto) {
    return this.authClient.send(AUTH_PATTERNS.REGISTER, dto);
  }

  @Post('login')
  @ApiResponse({ status: 200, type: AuthResultDto })
  @ApiOperation({operationId: 'login', summary: 'Login user and return access token'})
  login(@Body() dto: LoginDto) {
    return this.authClient.send(AUTH_PATTERNS.LOGIN, dto);
  }

  @Post('refresh')
  @ApiResponse({ status: 200, type: AuthResultDto })
  @ApiOperation({ operationId: 'refresh', summary: 'Exchange a refresh token for a new access/refresh token pair' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authClient.send(AUTH_PATTERNS.REFRESH, dto);
  }

  @Post('logout')
  @ApiOperation({ operationId: 'logout', summary: 'Revoke a refresh token' })
  logout(@Body() dto: RefreshTokenDto) {
    return this.authClient.send(AUTH_PATTERNS.LOGOUT, dto);
  }
}

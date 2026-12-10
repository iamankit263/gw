import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import type { AuthResultDto, LoginDto, RefreshTokenDto, RegisterDto, UserDto } from '@app/common';
import { User } from './entities/user.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';

interface RefreshPayload {
  sub: string;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<UserDto> {
    const existing = await this.users.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new RpcException({ status: 409, message: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.users.save(this.users.create({ email: dto.email, passwordHash }));
    return { id: user.id, email: user.email };
  }

  async login(dto: LoginDto): Promise<AuthResultDto> {
    const user = await this.users.findOne({ where: { email: dto.email } });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new RpcException({ status: 401, message: 'Invalid credentials' });
    }

    return this.issueTokens(user.id, user.email);
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthResultDto> {
    const payload = await this.verifyRefreshToken(dto.refreshToken);

    const stored = await this.refreshTokens.findOne({
      where: { tokenHash: this.hashToken(dto.refreshToken), userId: payload.sub },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new RpcException({ status: 401, message: 'Invalid or expired refresh token' });
    }

    stored.revokedAt = new Date();
    await this.refreshTokens.save(stored);

    return this.issueTokens(payload.sub, payload.email);
  }

  async logout(dto: RefreshTokenDto): Promise<{ success: true }> {
    const stored = await this.refreshTokens.findOne({ where: { tokenHash: this.hashToken(dto.refreshToken) } });
    if (stored && !stored.revokedAt) {
      stored.revokedAt = new Date();
      await this.refreshTokens.save(stored);
    }
    return { success: true };
  }

  private async issueTokens(userId: string, email: string): Promise<AuthResultDto> {
    const accessToken = await this.jwt.signAsync({ sub: userId, email });

    const refreshToken = await this.jwt.signAsync(
      { sub: userId, email, jti: randomUUID() },
      {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: Number(this.config.get('JWT_REFRESH_EXPIRES_IN_SECONDS') ?? 604800),
      },
    );

    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: this.decodeExpiry(refreshToken),
      }),
    );

    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(token: string): Promise<RefreshPayload> {
    try {
      return await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new RpcException({ status: 401, message: 'Invalid or expired refresh token' });
    }
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private decodeExpiry(token: string): Date {
    const { exp } = this.jwt.decode(token) as { exp: number };
    return new Date(exp * 1000);
  }
}

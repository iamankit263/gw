import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AuthGatewayController } from './auth-gateway.controller.js';
import { TasksGatewayController } from './tasks-gateway.controller.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
      }),
    }),
    ClientsModule.registerAsync([
      {
        name: 'AUTH_SERVICE',
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.TCP,
          options: {
            host: config.get('AUTH_TCP_HOST'),
            port: Number(config.get('AUTH_TCP_PORT')),
          },
        }),
      },
      {
        name: 'CORE_SERVICE',
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.TCP,
          options: {
            host: config.get('CORE_TCP_HOST'),
            port: Number(config.get('CORE_TCP_PORT')),
          },
        }),
      },
    ]),
  ],
  controllers: [AuthGatewayController, TasksGatewayController],
  providers: [JwtAuthGuard],
})
export class GatewayModule {}

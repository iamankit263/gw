import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoreController } from './core.controller.js';
import { CoreService } from './core.service.js';
import { Task } from './entities/task.entity.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('DB_HOST'),
        port: Number(config.get('DB_PORT')),
        username: config.get('DB_USER'),
        password: config.get('DB_PASS'),
        database: config.get('DB_NAME'),
        schema: 'core',
        entities: [Task],
        synchronize: false,
      }),
    }),
    TypeOrmModule.forFeature([Task]),
  ],
  controllers: [CoreController],
  providers: [CoreService],
})
export class CoreModule {}

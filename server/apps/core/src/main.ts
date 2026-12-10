import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { CoreModule } from './core.module.js';

async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(CoreModule, {
    transport: Transport.TCP,
    options: {
      host: process.env.CORE_TCP_HOST,
      port: Number(process.env.CORE_TCP_PORT),
    },
  });
  await app.listen();
}
await bootstrap();

import 'dotenv/config';
import { DataSource } from 'typeorm';
import { User } from './entities/user.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { DashboardUserEntity } from './dashboard/entities/dashboard-user.entity.js';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  schema: 'auth',
  entities: [User, RefreshToken, DashboardUserEntity],
  migrations: ['apps/auth/src/migrations/*.ts'],
});

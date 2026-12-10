import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Task } from './entities/task.entity.js';
import { AuditLogEntity, FeatureEntity, RbacRoleEntity, UserLocationEntity, UserRoleAssignmentEntity } from './dashboard/entities/rbac.entity.js';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  schema: 'core',
  entities: [Task, RbacRoleEntity, FeatureEntity, UserRoleAssignmentEntity, UserLocationEntity, AuditLogEntity],
  migrations: ['apps/core/src/migrations/*.ts'],
});

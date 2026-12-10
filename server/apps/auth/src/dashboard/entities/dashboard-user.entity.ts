import { EntitySchema } from 'typeorm';

export type DashboardUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  cognitoSub: string | null;
  roleId: number;
  legalEntityId: string | null;
  preferredLanguage: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export const DashboardUserEntity = new EntitySchema<DashboardUser>({
  name: 'DashboardUser',
  schema: 'dash_auth',
  tableName: 'users',
  columns: {
    id: { type: 'uuid', primary: true, generated: 'uuid' },
    firstName: { name: 'first_name', type: 'varchar', length: 100 },
    lastName: { name: 'last_name', type: 'varchar', length: 100 },
    email: { type: 'varchar', length: 255 },
    cognitoSub: { name: 'cognito_sub', type: 'varchar', length: 64, nullable: true },
    roleId: { name: 'role_id', type: 'int' },
    legalEntityId: { name: 'legal_entity_id', type: 'uuid', nullable: true },
    preferredLanguage: { name: 'preferred_language', type: 'varchar', length: 8, nullable: true },
    isActive: { name: 'is_active', type: 'boolean', default: true },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
    updatedAt: { name: 'updated_at', type: 'timestamptz', updateDate: true },
  },
});

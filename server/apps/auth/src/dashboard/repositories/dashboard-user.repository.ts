import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DashboardUser, DashboardUserEntity } from '../entities/dashboard-user.entity.js';

export type NewDashboardUser = Pick<DashboardUser, 'firstName' | 'lastName' | 'email' | 'roleId'> &
  Partial<Pick<DashboardUser, 'legalEntityId' | 'cognitoSub' | 'preferredLanguage'>>;

export type DashboardUserChanges = Partial<
  Pick<DashboardUser, 'firstName' | 'lastName' | 'roleId' | 'legalEntityId' | 'preferredLanguage' | 'isActive'>
>;

@Injectable()
export class DashboardUserRepository {
  constructor(
    @InjectRepository(DashboardUserEntity) private readonly repo: Repository<DashboardUser>,
  ) {}

  async findById(id: string): Promise<DashboardUser | null> {
    return this.repo.findOne({ where: { id } });
  }

  async findByEmail(email: string): Promise<DashboardUser | null> {
    return this.repo
      .createQueryBuilder('user')
      .where('lower(user.email) = lower(:email)', { email })
      .getOne();
  }

  async findByCognitoSub(cognitoSub: string): Promise<DashboardUser | null> {
    return this.repo.findOne({ where: { cognitoSub } });
  }

  async linkCognitoSub(id: string, cognitoSub: string): Promise<void> {
    await this.repo.update(id, { cognitoSub });
  }

  async create(user: NewDashboardUser): Promise<DashboardUser> {
    return this.repo.save(
      this.repo.create({
        legalEntityId: null,
        cognitoSub: null,
        preferredLanguage: null,
        ...user,
        isActive: true,
      }),
    );
  }

  async listByLegalEntity(legalEntityId: string): Promise<DashboardUser[]> {
    return this.repo.find({ where: { legalEntityId }, order: { firstName: 'ASC', lastName: 'ASC' } });
  }

  async listAll(): Promise<DashboardUser[]> {
    return this.repo.find({ order: { firstName: 'ASC', lastName: 'ASC' } });
  }

  async update(id: string, changes: DashboardUserChanges): Promise<DashboardUser | null> {
    if (Object.keys(changes).length > 0) await this.repo.update(id, changes);
    return this.repo.findOne({ where: { id } });
  }

  async countActiveWithRole(roleId: number, legalEntityId: string): Promise<number> {
    return this.repo.count({ where: { roleId, legalEntityId, isActive: true } });
  }
}

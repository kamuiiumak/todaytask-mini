import { UserRole } from './auth.model';

export interface UserAdminDto {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly role: UserRole;
  readonly isActive: boolean;
  readonly taskCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

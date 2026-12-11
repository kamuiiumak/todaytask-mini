export type UserRole = 'user' | 'admin';

export interface AuthUser {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly role: UserRole;
}

export interface LoginRequest {
  readonly username: string;
  readonly password: string;
}

export interface RegisterRequest {
  readonly username: string;
  readonly password: string;
  readonly displayName: string;
}

export interface PublicKeyResponse {
  readonly publicKeyPem: string;
  readonly algorithm: string;
}

export interface LoginResponse {
  readonly expiresAt: string;
  readonly user: AuthUser;
}

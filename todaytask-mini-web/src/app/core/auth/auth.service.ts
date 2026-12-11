import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  catchError,
  finalize,
  firstValueFrom,
  forkJoin,
  from,
  map,
  Observable,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { API_BASE_URL, USE_MOCK_DATA } from '../api/api.tokens';
import { SKIP_ERROR_SNACKBAR } from '../interceptors/problem-details.interceptor';
import {
  AuthUser,
  LoginRequest,
  LoginResponse,
  PublicKeyResponse,
  RegisterRequest,
} from '../models/auth.model';
import { encryptPasswordWithRsa } from './crypto.util';

const LEGACY_AUTH_STORAGE_KEY = 'todaytask_auth';

const MOCK_ACCOUNTS: ReadonlyArray<{ user: AuthUser; password: string }> = [
  {
    user: { id: 'u-admin', username: 'admin', displayName: 'ผู้ดูแลระบบ', role: 'admin' },
    password: 'Admin@1234',
  },
  {
    user: { id: 'u-001', username: 'user01', displayName: 'ธนกร ส.', role: 'user' },
    password: 'User@1234',
  },
  {
    user: { id: 'u-002', username: 'user02', displayName: 'นภาพร ม.', role: 'user' },
    password: 'User@1234',
  },
];

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);

  private readonly userState = signal<AuthUser | null>(null);
  private mockAccounts = [...MOCK_ACCOUNTS];
  private cachedPublicKeyPem: string | null = null;

  readonly currentUser = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => this.userState() !== null);
  readonly isAdmin = computed(() => this.userState()?.role === 'admin');

  constructor() {
    this.clearLegacyStorage();
  }

  async restoreSession(): Promise<void> {
    this.clearLegacyStorage();
    if (this.useMockData) {
      return;
    }

    try {
      const user = await firstValueFrom(
        this.http.get<AuthUser>(`${this.baseUrl}/auth/me`, {
          context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
        }),
      );
      this.userState.set(user);
    } catch {
      this.userState.set(null);
    }
  }

  login(request: LoginRequest): Observable<LoginResponse> {
    const username = request.username.trim();
    const password = request.password;

    if (!this.useMockData) {
      return this.postEncryptedAuth('login', password, (encryptedPassword) => ({
        username,
        encryptedPassword,
      }));
    }

    const match = this.mockAccounts.find(
      (a) =>
        a.user.username.toLowerCase() === username.toLowerCase() && a.password === password,
    );

    if (!match) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            statusText: 'Unauthorized',
            error: {
              status: 401,
              title: 'ไม่ได้รับอนุญาต',
              detail: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
            },
          }),
      );
    }

    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const response: LoginResponse = {
      expiresAt,
      user: match.user,
    };
    this.setSession(response);
    return of(response);
  }

  register(request: RegisterRequest): Observable<LoginResponse> {
    const username = request.username.trim();
    const displayName = request.displayName.trim();
    const password = request.password;

    if (!this.useMockData) {
      return this.postEncryptedAuth('register', password, (encryptedPassword) => ({
        username,
        displayName,
        encryptedPassword,
      }));
    }

    const normalized = username.toLowerCase();
    const duplicate = this.mockAccounts.some(
      (a) => a.user.username.toLowerCase() === normalized,
    );

    if (duplicate) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            statusText: 'Conflict',
            error: {
              status: 409,
              title: 'ข้อมูลขัดแย้งกับเงื่อนไขระบบ',
              detail: 'ชื่อผู้ใช้นี้ถูกใช้งานแล้ว',
              errors: { username: ['ชื่อผู้ใช้นี้ถูกใช้งานแล้ว'] },
            },
          }),
      );
    }

    const user: AuthUser = {
      id: `u-${Date.now()}`,
      username: normalized,
      displayName,
      role: 'user',
    };
    this.mockAccounts = [...this.mockAccounts, { user, password }];

    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const response: LoginResponse = {
      expiresAt,
      user,
    };
    this.setSession(response);
    return of(response);
  }

  setSession(response: LoginResponse): void {
    this.userState.set(response.user);
    this.clearLegacyStorage();
  }

  encryptForRequest(plainText: string): Observable<string> {
    return this.encryptPassword(plainText);
  }

  invalidatePublicKeyCache(): void {
    this.cachedPublicKeyPem = null;
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    if (!this.useMockData) {
      return forkJoin([
        this.encryptPassword(currentPassword),
        this.encryptPassword(newPassword),
      ]).pipe(
        switchMap(([encryptedCurrentPassword, encryptedNewPassword]) =>
          this.http.post<void>(
            `${this.baseUrl}/auth/change-password`,
            { encryptedCurrentPassword, encryptedNewPassword },
            { context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true) },
          ),
        ),
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 400) {
            this.cachedPublicKeyPem = null;
          }
          return throwError(() => err);
        }),
      );
    }

    const currentUser = this.userState();
    const accountIndex = currentUser
      ? this.mockAccounts.findIndex((a) => a.user.id === currentUser.id)
      : -1;

    if (accountIndex < 0) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            statusText: 'Unauthorized',
            error: { status: 401, title: 'ไม่ได้รับอนุญาต', detail: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' },
          }),
      );
    }

    if (this.mockAccounts[accountIndex].password !== currentPassword) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            statusText: 'Bad Request',
            error: {
              status: 400,
              title: 'ข้อมูลไม่ถูกต้อง',
              detail: 'รหัสผ่านเดิมไม่ถูกต้อง',
              errors: { currentPassword: ['รหัสผ่านเดิมไม่ถูกต้อง'] },
            },
          }),
      );
    }

    if (currentPassword === newPassword) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            statusText: 'Bad Request',
            error: {
              status: 400,
              title: 'ข้อมูลไม่ถูกต้อง',
              detail: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม',
              errors: { newPassword: ['รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม'] },
            },
          }),
      );
    }

    this.mockAccounts = this.mockAccounts.map((acc, idx) =>
      idx === accountIndex ? { ...acc, password: newPassword } : acc,
    );
    return of(undefined);
  }

  clearSession(redirect = true): void {
    this.userState.set(null);
    this.clearLegacyStorage();
    if (redirect) {
      void this.router.navigateByUrl('/login');
    }
  }

  logout(redirect = true): void {
    if (this.useMockData) {
      this.clearSession(redirect);
      return;
    }

    this.http
      .post<void>(
        `${this.baseUrl}/auth/logout`,
        {},
        { context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true) },
      )
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.clearSession(redirect)),
      )
      .subscribe();
  }

  private clearLegacyStorage(): void {
    try {
      localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors in restricted/test environments.
    }
  }

  private encryptPassword(plainPassword: string): Observable<string> {
    const pem$ = this.cachedPublicKeyPem
      ? of(this.cachedPublicKeyPem)
      : this.http
          .get<PublicKeyResponse>(`${this.baseUrl}/auth/public-key`, {
            context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
          })
          .pipe(
            map((res) => {
              this.cachedPublicKeyPem = res.publicKeyPem;
              return res.publicKeyPem;
            }),
          );

    return pem$.pipe(
      switchMap((pem) => from(encryptPasswordWithRsa(plainPassword, pem))),
      catchError((err: unknown) => {
        this.cachedPublicKeyPem = null;
        return throwError(() => err);
      }),
    );
  }

  private postEncryptedAuth(
    endpoint: 'login' | 'register',
    plainPassword: string,
    buildBody: (encryptedPassword: string) => Record<string, string>,
  ): Observable<LoginResponse> {
    return this.encryptPassword(plainPassword).pipe(
      switchMap((encryptedPassword) =>
        this.http.post<LoginResponse>(
          `${this.baseUrl}/auth/${endpoint}`,
          buildBody(encryptedPassword),
          { context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true) },
        ),
      ),
      tap((response) => this.setSession(response)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 400) {
          this.cachedPublicKeyPem = null;
        }
        return throwError(() => err);
      }),
    );
  }
}

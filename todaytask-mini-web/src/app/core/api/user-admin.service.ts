import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, of, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { SKIP_ERROR_SNACKBAR } from '../interceptors/problem-details.interceptor';
import { UserAdminDto } from '../models/user-admin.model';
import { API_BASE_URL, USE_MOCK_DATA } from './api.tokens';

const INITIAL_MOCK_USERS: readonly UserAdminDto[] = [
  {
    id: 'u-admin',
    username: 'admin',
    displayName: 'ผู้ดูแลระบบ',
    role: 'admin',
    isActive: true,
    taskCount: 0,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
  {
    id: 'u-001',
    username: 'user01',
    displayName: 'ธนกร ส.',
    role: 'user',
    isActive: true,
    taskCount: 15,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  },
  {
    id: 'u-002',
    username: 'user02',
    displayName: 'นภาพร ม.',
    role: 'user',
    isActive: true,
    taskCount: 9,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  },
];

@Injectable({ providedIn: 'root' })
export class UserAdminService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);

  private mockUsers: UserAdminDto[] = [...INITIAL_MOCK_USERS];

  getAll(): Observable<UserAdminDto[]> {
    if (!this.useMockData) {
      return this.http.get<UserAdminDto[]>(`${this.baseUrl}/users`);
    }

    return of([...this.mockUsers]);
  }

  resetPassword(userId: string, newPassword: string): Observable<void> {
    if (!this.useMockData) {
      return this.auth.encryptForRequest(newPassword).pipe(
        switchMap((encryptedNewPassword) =>
          this.http.post<void>(
            `${this.baseUrl}/users/${userId}/reset-password`,
            { encryptedNewPassword },
            { context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true) },
          ),
        ),
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 400) {
            this.auth.invalidatePublicKeyCache();
          }
          return throwError(() => err);
        }),
      );
    }

    const exists = this.mockUsers.some((u) => u.id === userId);
    if (!exists) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            statusText: 'Not Found',
            error: { status: 404, title: 'ไม่พบข้อมูล', detail: 'ไม่พบผู้ใช้งาน' },
          }),
      );
    }
    return of(undefined);
  }

  updateStatus(userId: string, isActive: boolean): Observable<UserAdminDto> {
    if (!this.useMockData) {
      return this.http.patch<UserAdminDto>(`${this.baseUrl}/users/${userId}/status`, { isActive });
    }

    const currentUser = this.auth.currentUser();
    if (currentUser?.id === userId && !isActive) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            statusText: 'Conflict',
            error: {
              status: 409,
              title: 'ข้อมูลขัดแย้งกับเงื่อนไขระบบ',
              detail: 'ไม่สามารถปิดใช้งานบัญชีของตนเองได้',
            },
          }),
      );
    }

    let updated: UserAdminDto | undefined;
    this.mockUsers = this.mockUsers.map((u) => {
      if (u.id === userId) {
        updated = { ...u, isActive, updatedAt: new Date().toISOString() };
        return updated;
      }
      return u;
    });

    if (!updated) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            statusText: 'Not Found',
            error: { status: 404, title: 'ไม่พบข้อมูล', detail: 'ไม่พบผู้ใช้งาน' },
          }),
      );
    }

    return of(updated);
  }
}

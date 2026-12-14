import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { SKIP_ERROR_SNACKBAR } from '../interceptors/problem-details.interceptor';
import {
  CreateSupportRequestPayload,
  CreateSupportRequestResponse,
  PendingCountResponse,
  SupportRequestDto,
  SupportRequestStatus,
} from '../models/support-request.model';
import { API_BASE_URL, USE_MOCK_DATA } from './api.tokens';
import { buildHttpParams } from './mock-data.store';

const INITIAL_MOCK_SUPPORT_REQUESTS: readonly SupportRequestDto[] = [
  {
    id: 'sr-mock-1',
    userId: 'u-001',
    username: 'user01',
    displayName: 'ธนกร ส.',
    userIsActive: true,
    requestType: 'forgot_password',
    contactInfo: 'เบอร์ภายใน 1204',
    message: 'ลืมรหัสผ่านเข้าใช้งานระบบไม่ได้ครับ รบกวนช่วยรีเซ็ตให้หน่อย',
    hasRequestedPassword: true,
    status: 'pending',
    resolutionNote: null,
    resolvedBy: null,
    resolvedAt: null,
    createdAt: '2026-12-11T08:30:00+07:00',
    updatedAt: '2026-12-11T08:30:00+07:00',
  },
];

@Injectable({ providedIn: 'root' })
export class SupportRequestService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);

  private mockRequests: SupportRequestDto[] = [...INITIAL_MOCK_SUPPORT_REQUESTS];

  readonly pendingCount = signal(0);

  create(payload: CreateSupportRequestPayload): Observable<CreateSupportRequestResponse> {
    if (!this.useMockData) {
      const baseBody = {
        username: payload.username,
        requestType: payload.requestType,
        contactInfo: payload.contactInfo,
        message: payload.message,
      };

      if (payload.requestedPassword) {
        return this.auth.encryptForRequest(payload.requestedPassword).pipe(
          switchMap((encryptedRequestedPassword) =>
            this.http.post<CreateSupportRequestResponse>(
              `${this.baseUrl}/support-requests`,
              { ...baseBody, encryptedRequestedPassword },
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

      return this.http.post<CreateSupportRequestResponse>(
        `${this.baseUrl}/support-requests`,
        baseBody,
        { context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true) },
      );
    }

    const now = new Date().toISOString();
    const rawUsername = payload.username.trim();
    const known = rawUsername.toLowerCase() === 'user01';
    const created: SupportRequestDto = {
      id: `sr-${Date.now()}`,
      userId: known ? 'u-001' : null,
      username: known ? 'user01' : rawUsername,
      displayName: known ? 'ธนกร ส.' : null,
      userIsActive: known ? true : null,
      requestType: payload.requestType,
      contactInfo: payload.contactInfo?.trim() || null,
      message: payload.message?.trim() || null,
      hasRequestedPassword: Boolean(payload.requestedPassword),
      status: 'pending',
      resolutionNote: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.mockRequests = [created, ...this.mockRequests];
    this.syncMockPendingCount();
    return of({ message: 'ส่งคำขอถึงผู้ดูแลระบบเรียบร้อยแล้ว กรุณารอการติดต่อกลับ' });
  }

  getAll(status?: SupportRequestStatus): Observable<SupportRequestDto[]> {
    if (!this.useMockData) {
      const params = buildHttpParams({ status });
      return this.http.get<SupportRequestDto[]>(`${this.baseUrl}/support-requests`, { params }).pipe(
        tap((items) => {
          if (!status) {
            this.pendingCount.set(items.filter((i) => i.status === 'pending').length);
          }
        }),
      );
    }

    const filtered = status
      ? this.mockRequests.filter((r) => r.status === status)
      : [...this.mockRequests];
    const sorted = [...filtered].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'pending' ? -1 : 1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    if (!status) {
      this.syncMockPendingCount();
    }
    return of(sorted);
  }

  refreshPendingCount(): void {
    if (this.useMockData) {
      this.syncMockPendingCount();
      return;
    }

    this.http
      .get<PendingCountResponse>(`${this.baseUrl}/support-requests/pending-count`, {
        context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
      })
      .pipe(catchError(() => of<PendingCountResponse>({ pendingCount: 0 })))
      .subscribe((res) => this.pendingCount.set(res.pendingCount));
  }

  resetPendingCount(): void {
    this.pendingCount.set(0);
  }

  resolve(id: string, resolutionNote?: string): Observable<SupportRequestDto> {
    if (!this.useMockData) {
      return this.http
        .patch<SupportRequestDto>(`${this.baseUrl}/support-requests/${id}/resolve`, {
          resolutionNote: resolutionNote?.trim() || null,
        })
        .pipe(tap(() => this.refreshPendingCount()));
    }

    const now = new Date().toISOString();
    const resolvedBy = this.auth.currentUser()?.username ?? 'admin';
    let updated: SupportRequestDto | undefined;

    this.mockRequests = this.mockRequests.map((r) => {
      if (r.id === id) {
        updated = {
          ...r,
          status: 'resolved',
          resolutionNote: resolutionNote?.trim() || r.resolutionNote,
          resolvedBy,
          resolvedAt: now,
          updatedAt: now,
        };
        return updated;
      }
      return r;
    });

    this.syncMockPendingCount();
    return of(updated!);
  }

  approvePasswordReset(id: string): Observable<SupportRequestDto> {
    if (!this.useMockData) {
      return this.http
        .post<SupportRequestDto>(`${this.baseUrl}/support-requests/${id}/approve-password-reset`, {})
        .pipe(tap(() => this.refreshPendingCount()));
    }

    const now = new Date().toISOString();
    const resolvedBy = this.auth.currentUser()?.username ?? 'admin';
    let updated: SupportRequestDto | undefined;

    this.mockRequests = this.mockRequests.map((r) => {
      if (r.id === id) {
        updated = {
          ...r,
          hasRequestedPassword: false,
          status: 'resolved',
          resolutionNote: 'อนุมัติเปลี่ยนรหัสผ่านตามคำขอแล้ว',
          resolvedBy,
          resolvedAt: now,
          updatedAt: now,
        };
        return updated;
      }
      return r;
    });

    this.syncMockPendingCount();
    return of(updated!);
  }

  private syncMockPendingCount(): void {
    this.pendingCount.set(this.mockRequests.filter((r) => r.status === 'pending').length);
  }
}

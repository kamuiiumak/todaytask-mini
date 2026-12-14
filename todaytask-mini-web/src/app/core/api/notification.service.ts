import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, Observable, of, tap } from 'rxjs';
import { SKIP_ERROR_SNACKBAR } from '../interceptors/problem-details.interceptor';
import {
  NotificationDto,
  NotificationListResponse,
  UnreadCountResponse,
} from '../models/notification.model';
import { API_BASE_URL, USE_MOCK_DATA } from './api.tokens';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);

  private readonly itemsState = signal<readonly NotificationDto[]>([]);
  private readonly unreadCountState = signal(0);
  private readonly loadingState = signal(false);

  readonly notifications = this.itemsState.asReadonly();
  readonly unreadCount = this.unreadCountState.asReadonly();
  readonly loading = this.loadingState.asReadonly();

  loadNotifications(limit = 20): Observable<NotificationListResponse> {
    if (this.useMockData) {
      const response: NotificationListResponse = {
        items: this.itemsState(),
        unreadCount: this.unreadCountState(),
      };
      return of(response);
    }

    this.loadingState.set(true);
    return this.http
      .get<NotificationListResponse>(`${this.baseUrl}/notifications`, {
        params: { limit: String(limit) },
        context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
      })
      .pipe(
        tap((res) => {
          this.itemsState.set(res.items);
          this.unreadCountState.set(res.unreadCount);
        }),
        finalize(() => this.loadingState.set(false)),
      );
  }

  refreshUnreadCount(): void {
    if (this.useMockData) {
      return;
    }

    this.http
      .get<UnreadCountResponse>(`${this.baseUrl}/notifications/unread-count`, {
        context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
      })
      .pipe(catchError(() => of({ unreadCount: this.unreadCountState() })))
      .subscribe((res) => this.unreadCountState.set(res.unreadCount));
  }

  markAsRead(id: string): Observable<NotificationDto> {
    if (this.useMockData) {
      const nowIso = new Date().toISOString();
      let updatedItem: NotificationDto | undefined;
      this.itemsState.update((list) =>
        list.map((item) => {
          if (item.id === id) {
            updatedItem = item.isRead ? item : { ...item, isRead: true, readAt: nowIso };
            return updatedItem;
          }
          return item;
        }),
      );
      this.unreadCountState.set(this.itemsState().filter((item) => !item.isRead).length);
      return of(
        updatedItem ?? {
          id,
          type: 'system',
          title: '',
          message: '',
          linkUrl: null,
          referenceId: null,
          isRead: true,
          readAt: nowIso,
          createdAt: nowIso,
        },
      );
    }

    return this.http
      .patch<NotificationDto>(`${this.baseUrl}/notifications/${id}/read`, {}, {
        context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
      })
      .pipe(
        tap((updated) => {
          const next = this.itemsState().map((item) => (item.id === updated.id ? updated : item));
          this.itemsState.set(next);
          this.unreadCountState.set(next.filter((item) => !item.isRead).length);
        }),
      );
  }

  markAllAsRead(): Observable<void> {
    if (this.useMockData) {
      const nowIso = new Date().toISOString();
      this.itemsState.update((list) =>
        list.map((item) => (item.isRead ? item : { ...item, isRead: true, readAt: nowIso })),
      );
      this.unreadCountState.set(0);
      return of(void 0);
    }

    return this.http
      .patch<void>(`${this.baseUrl}/notifications/read-all`, {}, {
        context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true),
      })
      .pipe(
        tap(() => {
          const nowIso = new Date().toISOString();
          this.itemsState.update((list) =>
            list.map((item) => (item.isRead ? item : { ...item, isRead: true, readAt: nowIso })),
          );
          this.unreadCountState.set(0);
        }),
      );
  }

  reset(): void {
    this.itemsState.set([]);
    this.unreadCountState.set(0);
    this.loadingState.set(false);
  }
}

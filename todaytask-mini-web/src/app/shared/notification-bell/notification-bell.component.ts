import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { interval } from 'rxjs';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { NotificationService } from '../../core/api/notification.service';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService, TranslatePipe } from '../../core/i18n';
import { NotificationDto, NotificationType } from '../../core/models/notification.model';

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBellComponent {
  private readonly notificationService = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly useMockData = inject(USE_MOCK_DATA);
  protected readonly i18n = inject(I18nService);

  protected readonly notifications = this.notificationService.notifications;
  protected readonly unreadCount = this.notificationService.unreadCount;
  protected readonly loading = this.notificationService.loading;
  protected readonly badgeLabel = computed(() => {
    const count = this.unreadCount();
    return count > 9 ? '9+' : String(count);
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.auth.isAuthenticated()) {
        this.notificationService.reset();
        return;
      }

      this.notificationService.refreshUnreadCount();

      if (!this.useMockData) {
        const pollSub = interval(60_000).subscribe(() => {
          this.notificationService.refreshUnreadCount();
        });
        onCleanup(() => pollSub.unsubscribe());
      }
    });
  }

  protected onMenuOpened(): void {
    this.notificationService.loadNotifications().subscribe({
      error: () => {
        // Ignore transient fetch errors; user can reopen to retry.
      },
    });
  }

  protected onSelect(item: NotificationDto): void {
    if (!item.isRead) {
      this.notificationService.markAsRead(item.id).subscribe({
        error: () => {
          // Ignore error and still navigate if link exists.
        },
      });
    }

    if (item.linkUrl) {
      void this.router.navigateByUrl(item.linkUrl);
    }
  }

  protected onMarkAllRead(event: MouseEvent): void {
    event.stopPropagation();
    if (this.unreadCount() === 0) {
      return;
    }
    this.notificationService.markAllAsRead().subscribe({
      error: () => {
        // Ignore error; state remains unchanged.
      },
    });
  }

  protected iconFor(type: NotificationType): string {
    switch (type) {
      case 'support_request_created':
        return 'support_agent';
      case 'support_request_resolved':
        return 'verified_user';
      case 'user_registered':
        return 'person_add';
      case 'task_pending_reminder':
        return 'pending_actions';
      case 'password_reset':
        return 'lock_reset';
      default:
        return 'notifications';
    }
  }
}

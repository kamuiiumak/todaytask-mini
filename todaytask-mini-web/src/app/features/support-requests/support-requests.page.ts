import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { SupportRequestService } from '../../core/api/support-request.service';
import { I18nService, TranslatePipe } from '../../core/i18n';
import {
  SupportRequestDto,
  SupportRequestStatus,
  SupportRequestType,
} from '../../core/models/support-request.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/confirm-dialog/confirm-dialog.component';
import {
  ResetPasswordDialogComponent,
  ResetPasswordDialogData,
} from '../users/reset-password-dialog/reset-password-dialog.component';

type FilterStatus = 'all' | SupportRequestStatus;

@Component({
  selector: 'app-support-requests-page',
  standalone: true,
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTableModule,
    MatTooltipModule,
    EmptyStateComponent,
    TranslatePipe,
  ],
  templateUrl: './support-requests.page.html',
  styleUrl: './support-requests.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportRequestsPage implements OnInit {
  private readonly supportService = inject(SupportRequestService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  private activeLoadSub?: Subscription;

  protected readonly displayedColumns: readonly string[] = [
    'user',
    'requestType',
    'details',
    'contactInfo',
    'createdAt',
    'status',
    'actions',
  ];

  protected readonly requests = signal<SupportRequestDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly filterStatus = signal<FilterStatus>('all');
  protected readonly resolvingIds = signal<ReadonlySet<string>>(new Set());

  protected readonly pendingCount = computed(
    () => this.requests().filter((r) => r.status === 'pending').length,
  );
  protected readonly resolvedCount = computed(
    () => this.requests().filter((r) => r.status === 'resolved').length,
  );

  protected readonly filteredRequests = computed(() => {
    const filter = this.filterStatus();
    if (filter === 'all') {
      return this.requests();
    }
    return this.requests().filter((r) => r.status === filter);
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.activeLoadSub?.unsubscribe());
  }

  ngOnInit(): void {
    this.loadRequests();
  }

  protected loadRequests(): void {
    this.activeLoadSub?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.activeLoadSub = this.supportService.getAll().subscribe({
      next: (items) => {
        this.requests.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('ไม่สามารถโหลดรายการคำขอช่วยเหลือได้ กรุณาลองใหม่อีกครั้ง');
      },
    });
  }

  protected onFilterChange(status: FilterStatus): void {
    this.filterStatus.set(status);
  }

  protected getTypeLabel(type: SupportRequestType): string {
    switch (type) {
      case 'forgot_password':
        return this.i18n.t('support.typeForgotPassword');
      case 'account_issue':
        return this.i18n.t('support.typeAccountIssue');
      case 'other':
        return this.i18n.t('support.typeOther');
      default:
        return type;
    }
  }

  protected formatDateTime(iso: string | null): string {
    return this.i18n.formatDateTime(iso);
  }

  protected isResolving(id: string): boolean {
    return this.resolvingIds().has(id);
  }

  protected openResetPassword(req: SupportRequestDto): void {
    if (!req.userId) {
      return;
    }

    const ref = this.dialog.open<ResetPasswordDialogComponent, ResetPasswordDialogData, boolean>(
      ResetPasswordDialogComponent,
      {
        width: '440px',
        maxWidth: '95vw',
        autoFocus: 'first-tabbable',
        data: {
          user: {
            id: req.userId,
            username: req.username,
            displayName: req.displayName ?? req.username,
            role: 'user',
            isActive: req.userIsActive ?? true,
            taskCount: 0,
            createdAt: req.createdAt,
            updatedAt: req.updatedAt,
          },
        },
      },
    );

    ref.afterClosed().subscribe((resetDone) => {
      if (resetDone) {
        this.resolveRequest(req, 'รีเซ็ตรหัสผ่านให้เรียบร้อยแล้ว', true);
      }
    });
  }

  protected approvePasswordReset(req: SupportRequestDto): void {
    if (!req.userId || !req.hasRequestedPassword || req.status === 'resolved' || this.isResolving(req.id)) {
      return;
    }

    const displayLabel = req.displayName ? `${req.displayName} (@${req.username})` : `@${req.username}`;

    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        width: '520px',
        maxWidth: '95vw',
        data: {
          title: this.i18n.t('support.confirmApproveTitle'),
          message: this.i18n.t('support.confirmApproveMsg', { user: displayLabel }),
          confirmText: this.i18n.t('common.confirm'),
          cancelText: this.i18n.t('common.cancel'),
          icon: 'verified_user',
        },
      },
    );

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }

      this.setResolving(req.id, true);
      this.supportService.approvePasswordReset(req.id).subscribe({
        next: (updated) => {
          this.setResolving(req.id, false);
          this.requests.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
          this.snackBar.open(
            `อนุมัติเปลี่ยนรหัสผ่านให้ @${req.username} เรียบร้อยแล้ว`,
            'ปิด',
            { duration: 3500 },
          );
        },
        error: () => {
          this.setResolving(req.id, false);
        },
      });
    });
  }

  protected confirmResolveRequest(req: SupportRequestDto): void {
    if (req.status === 'resolved' || this.isResolving(req.id)) {
      return;
    }

    const displayLabel = req.displayName ? `${req.displayName} (@${req.username})` : `@${req.username}`;

    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        width: '520px',
        maxWidth: '95vw',
        data: {
          title: this.i18n.t('support.confirmResolveTitle'),
          message: this.i18n.t('support.confirmResolveMsg', { user: displayLabel }),
          confirmText: this.i18n.t('common.confirm'),
          cancelText: this.i18n.t('common.cancel'),
          icon: 'task_alt',
        },
      },
    );

    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.resolveRequest(req);
      }
    });
  }

  private resolveRequest(
    req: SupportRequestDto,
    resolutionNote?: string,
    afterPasswordReset = false,
  ): void {
    if (req.status === 'resolved' || this.isResolving(req.id)) {
      return;
    }

    this.setResolving(req.id, true);
    this.supportService.resolve(req.id, resolutionNote).subscribe({
      next: (updated) => {
        this.setResolving(req.id, false);
        this.requests.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        this.snackBar.open(
          afterPasswordReset
            ? `รีเซ็ตรหัสผ่านให้ @${req.username} และปิดคำขอแล้ว`
            : `ทำเครื่องหมายคำขอของ @${req.username} ว่าดำเนินการแล้ว`,
          'ปิด',
          { duration: 3500 },
        );
      },
      error: () => {
        this.setResolving(req.id, false);
      },
    });
  }

  private setResolving(id: string, busy: boolean): void {
    this.resolvingIds.update((current) => {
      const next = new Set(current);
      if (busy) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }
}

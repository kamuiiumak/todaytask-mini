import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { UserAdminService } from '../../core/api/user-admin.service';
import { AuthService } from '../../core/auth/auth.service';
import { TranslatePipe } from '../../core/i18n';
import { UserAdminDto } from '../../core/models/user-admin.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import {
  ResetPasswordDialogComponent,
  ResetPasswordDialogData,
} from './reset-password-dialog/reset-password-dialog.component';

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    MatTableModule,
    MatTooltipModule,
    EmptyStateComponent,
    TranslatePipe,
  ],
  templateUrl: './users.page.html',
  styleUrl: './users.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersPage implements OnInit {
  private readonly userAdminService = inject(UserAdminService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  private activeLoadSub?: Subscription;

  protected readonly displayedColumns: readonly string[] = [
    'username',
    'displayName',
    'role',
    'taskCount',
    'isActive',
    'actions',
  ];

  protected readonly users = signal<UserAdminDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly togglingIds = signal<ReadonlySet<string>>(new Set());

  constructor() {
    this.destroyRef.onDestroy(() => this.activeLoadSub?.unsubscribe());
  }

  ngOnInit(): void {
    this.loadUsers();
  }

  protected isSelf(user: UserAdminDto): boolean {
    return this.auth.currentUser()?.id === user.id;
  }

  protected isToggling(id: string): boolean {
    return this.togglingIds().has(id);
  }

  protected loadUsers(): void {
    this.activeLoadSub?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.activeLoadSub = this.userAdminService.getAll().subscribe({
      next: (items) => {
        this.users.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('ไม่สามารถโหลดรายชื่อผู้ใช้งานได้ กรุณาลองใหม่อีกครั้ง');
      },
    });
  }

  protected onToggleActive(user: UserAdminDto, event: MatSlideToggleChange): void {
    const nextValue = event.checked;
    const previousValue = user.isActive;

    if (nextValue === previousValue || this.isSelf(user) || this.isToggling(user.id)) {
      event.source.checked = previousValue;
      return;
    }

    this.setToggling(user.id, true);

    this.userAdminService.updateStatus(user.id, nextValue).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((u) => (u.id === updated.id ? updated : u)));
        this.setToggling(user.id, false);
        this.snackBar.open(
          `${nextValue ? 'เปิด' : 'ปิด'}ใช้งานบัญชี "${updated.username}" แล้ว`,
          'ปิด',
          { duration: 2500 },
        );
      },
      error: () => {
        event.source.checked = previousValue;
        this.setToggling(user.id, false);
      },
    });
  }

  protected openResetPasswordDialog(user: UserAdminDto): void {
    const ref = this.dialog.open<ResetPasswordDialogComponent, ResetPasswordDialogData, boolean>(
      ResetPasswordDialogComponent,
      {
        width: '440px',
        maxWidth: '95vw',
        autoFocus: 'first-tabbable',
        data: { user },
      },
    );

    ref.afterClosed().subscribe((resetDone) => {
      if (resetDone) {
        this.snackBar.open(
          `รีเซ็ตรหัสผ่านให้ "${user.displayName}" (@${user.username}) เรียบร้อยแล้ว`,
          'ปิด',
          { duration: 3500 },
        );
      }
    });
  }

  private setToggling(id: string, busy: boolean): void {
    this.togglingIds.update((current) => {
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

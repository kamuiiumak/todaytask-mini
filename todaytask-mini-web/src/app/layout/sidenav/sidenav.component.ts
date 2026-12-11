import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ADMIN_NAV_ITEMS, USER_NAV_ITEMS } from '../nav-items';
import { ChangePasswordDialogComponent } from './change-password-dialog/change-password-dialog.component';

@Component({
  selector: 'app-sidenav',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatListModule,
    MatIconModule,
    MatSnackBarModule,
    RouterLink,
    RouterLinkActive,
  ],
  templateUrl: './sidenav.component.html',
  styleUrl: './sidenav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidenavComponent {
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly userNavItems = USER_NAV_ITEMS;
  readonly adminNavItems = ADMIN_NAV_ITEMS;
  readonly currentUser = this.auth.currentUser;
  readonly isAdmin = this.auth.isAdmin;
  readonly roleLabel = computed(() => (this.isAdmin() ? 'ผู้ดูแลระบบ' : 'พนักงาน'));

  readonly itemSelect = output<void>();

  protected openChangePassword(): void {
    this.itemSelect.emit();
    const dialogRef = this.dialog.open(ChangePasswordDialogComponent, {
      width: '440px',
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
    });

    dialogRef.afterClosed().subscribe((changed) => {
      if (changed) {
        this.snackBar.open('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว', 'ปิด', { duration: 3000 });
      }
    });
  }

  protected onLogout(): void {
    this.itemSelect.emit();
    this.auth.logout(true);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ADMIN_NAV_ITEMS, USER_NAV_ITEMS } from '../nav-items';

@Component({
  selector: 'app-sidenav',
  standalone: true,
  imports: [MatButtonModule, MatListModule, MatIconModule, RouterLink, RouterLinkActive],
  templateUrl: './sidenav.component.html',
  styleUrl: './sidenav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidenavComponent {
  private readonly auth = inject(AuthService);

  readonly userNavItems = USER_NAV_ITEMS;
  readonly adminNavItems = ADMIN_NAV_ITEMS;
  readonly currentUser = this.auth.currentUser;
  readonly isAdmin = this.auth.isAdmin;
  readonly roleLabel = computed(() => (this.isAdmin() ? 'ผู้ดูแลระบบ' : 'พนักงาน'));

  readonly itemSelect = output<void>();

  protected onLogout(): void {
    this.itemSelect.emit();
    this.auth.logout(true);
  }
}

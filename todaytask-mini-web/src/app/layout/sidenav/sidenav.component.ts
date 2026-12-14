import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SupportRequestService } from '../../core/api/support-request.service';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService, TranslatePipe } from '../../core/i18n';
import { ADMIN_NAV_ITEMS, USER_NAV_ITEMS } from '../nav-items';

@Component({
  selector: 'app-sidenav',
  standalone: true,
  imports: [
    MatButtonModule,
    MatListModule,
    MatIconModule,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
  ],
  templateUrl: './sidenav.component.html',
  styleUrl: './sidenav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidenavComponent {
  private readonly auth = inject(AuthService);
  private readonly supportRequestService = inject(SupportRequestService);
  protected readonly i18n = inject(I18nService);

  readonly userNavItems = USER_NAV_ITEMS;
  readonly adminNavItems = ADMIN_NAV_ITEMS;
  readonly currentUser = this.auth.currentUser;
  readonly isAdmin = this.auth.isAdmin;
  readonly pendingSupportCount = this.supportRequestService.pendingCount;
  readonly roleLabel = computed(() =>
    this.isAdmin() ? this.i18n.t('nav.roleAdmin') : this.i18n.t('nav.roleUser'),
  );

  readonly itemSelect = output<void>();

  constructor() {
    effect(() => {
      if (this.isAdmin()) {
        this.supportRequestService.refreshPendingCount();
      } else {
        this.supportRequestService.resetPendingCount();
      }
    });
  }

  protected onLogout(): void {
    this.itemSelect.emit();
    this.auth.logout(true);
  }
}

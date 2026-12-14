import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { TranslatePipe } from '../../core/i18n';
import { LanguageSwitcherComponent } from '../../shared/language-switcher/language-switcher.component';
import { NotificationBellComponent } from '../../shared/notification-bell/notification-bell.component';
import { SidenavComponent } from '../sidenav/sidenav.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    MatSidenavModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    RouterOutlet,
    SidenavComponent,
    LanguageSwitcherComponent,
    NotificationBellComponent,
    TranslatePipe,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly breakpointObserver = inject(BreakpointObserver);

  protected readonly isMobile = toSignal(
    this.breakpointObserver.observe('(max-width: 767.98px)').pipe(map((result) => result.matches)),
    { initialValue: false },
  );

  protected onNavItemSelect(drawer: MatSidenav): void {
    if (this.isMobile()) {
      void drawer.close();
    }
  }
}

import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppLang, I18nService } from '../../core/i18n';

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './language-switcher.component.html',
  styleUrl: './language-switcher.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitcherComponent {
  protected readonly i18n = inject(I18nService);

  readonly compact = input(false);

  protected select(lang: AppLang): void {
    this.i18n.setLang(lang);
  }
}

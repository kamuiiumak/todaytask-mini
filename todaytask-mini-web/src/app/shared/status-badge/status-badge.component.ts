import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TASK_STATUS_META_MAP } from '../../core/config/task-rules';
import { I18nService, TranslationKey } from '../../core/i18n';
import { TaskStatus } from '../../core/models/task.model';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  private readonly i18n = inject(I18nService);

  readonly status = input.required<TaskStatus>();

  protected readonly meta = computed(() => {
    const base = TASK_STATUS_META_MAP[this.status()];
    return {
      ...base,
      label: this.i18n.t(`status.${base.status}` as TranslationKey),
    };
  });
}

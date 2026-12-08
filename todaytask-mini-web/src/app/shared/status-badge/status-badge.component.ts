import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TASK_STATUS_META_MAP } from '../../core/config/task-rules';
import { TaskStatus } from '../../core/models/task.model';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  readonly status = input.required<TaskStatus>();

  protected readonly meta = computed(() => TASK_STATUS_META_MAP[this.status()]);
}

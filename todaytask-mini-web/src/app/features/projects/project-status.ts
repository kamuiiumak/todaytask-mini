import { AbstractControl, ValidationErrors } from '@angular/forms';
import { PROJECT_RULES } from '../../core/config/task-rules';
import { ProjectStatus } from '../../core/models/project.model';

export interface ProjectStatusMeta {
  readonly value: ProjectStatus;
  readonly label: string;
  readonly tone: 'active' | 'on-hold' | 'completed';
}

export const PROJECT_STATUS_META: Readonly<Record<ProjectStatus, ProjectStatusMeta>> = {
  active: { value: 'active', label: 'กำลังดำเนินการ (active)', tone: 'active' },
  on_hold: { value: 'on_hold', label: 'ระงับชั่วคราว (on_hold)', tone: 'on-hold' },
  completed: { value: 'completed', label: 'เสร็จสิ้น (completed)', tone: 'completed' },
};

export const PROJECT_STATUS_OPTIONS: readonly ProjectStatusMeta[] = PROJECT_RULES.STATUSES.map(
  (status) => PROJECT_STATUS_META[status],
);

export const PROJECT_PRESET_COLORS: readonly string[] = [
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#475569',
] as const;

export function trimmedRequiredValidator(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { required: true };
  }
  return null;
}

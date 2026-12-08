import { TaskDto } from '../../core/models/task.model';
import { addDaysIso, formatThaiDate, isValidIsoDate } from './today-date';
import {
  DEFAULT_PROJECT_COLOR,
  groupTasksByProject,
  isTaskClosed,
  summarizeDaily,
  summarizeDay,
  UNKNOWN_PROJECT_LABEL,
} from './today-view';

function makeTask(overrides: Partial<TaskDto> & Pick<TaskDto, 'id'>): TaskDto {
  return {
    title: `งาน ${overrides.id}`,
    description: null,
    taskDate: '2026-12-02',
    duration: 1,
    status: 'active',
    completedAt: null,
    project: {
      id: 'proj-1',
      code: 'BT-HRMS',
      name: 'ระบบบริหารงานบุคคล',
      color: '#28376E',
    },
    category: {
      id: 'cat-2',
      nameTh: 'พัฒนาระบบ',
      nameEn: 'Development',
    },
    ...overrides,
  };
}

describe('today-date helpers', () => {
  it('should validate yyyy-MM-dd strictly (format and real calendar dates)', () => {
    expect(isValidIsoDate('2026-12-02')).toBe(true);
    expect(isValidIsoDate('2028-02-29')).toBe(true);

    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-1-2')).toBe(false);
    expect(isValidIsoDate('02/12/2026')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
    expect(isValidIsoDate(null)).toBe(false);
  });

  it('should add days across month and year boundaries', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysIso('2026-12-02', 0)).toBe('2026-12-02');
  });

  it('should format dates in Thai with Buddhist era year', () => {
    const text = formatThaiDate('2026-12-02');
    expect(text).toContain('2569');
    expect(text).toContain('ธันวาคม');
  });
});

describe('summarizeDay & summarizeDaily', () => {
  it('should return zeros for an empty day', () => {
    expect(summarizeDay([])).toEqual({
      totalCount: 0,
      completedCount: 0,
      percent: 0,
      totalHours: 0,
      overSoftLimit: false,
    });
  });

  it('should compute completed count, percent and total hours', () => {
    const summary = summarizeDay([
      makeTask({ id: 'a', status: 'completed', duration: 4 }),
      makeTask({ id: 'b', status: 'completed', duration: 1.5 }),
      makeTask({ id: 'c', status: 'completed', duration: 1 }),
      makeTask({ id: 'd', status: 'active', duration: 0.5 }),
      makeTask({ id: 'e', status: 'active', duration: 2 }),
    ]);

    expect(summary.totalCount).toBe(5);
    expect(summary.completedCount).toBe(3);
    expect(summary.percent).toBe(60);
    expect(summary.totalHours).toBe(9);
  });

  it('should flag overSoftLimit only when total hours are strictly greater than 9 (R7)', () => {
    const atLimit = summarizeDay([makeTask({ id: 'a', duration: 9 })]);
    expect(atLimit.overSoftLimit).toBe(false);

    const overLimit = summarizeDay([
      makeTask({ id: 'a', duration: 9 }),
      makeTask({ id: 'b', duration: 0.25 }),
    ]);
    expect(overLimit.totalHours).toBe(9.25);
    expect(overLimit.overSoftLimit).toBe(true);
  });

  it('should ignore closed_without_work tasks and handle 0 duration', () => {
    const summary = summarizeDay([
      makeTask({ id: 'a', status: 'active', duration: 0 }),
      makeTask({ id: 'b', status: 'closed_without_work', duration: 8 }),
    ]);

    expect(summary.totalCount).toBe(1);
    expect(summary.totalHours).toBe(0);
  });

  it('summarizeDaily should compute percent and R7 overSoftLimit from DailyTasksDto', () => {
    const summary = summarizeDaily({
      date: '2026-12-02',
      items: [],
      totalHours: 9.5,
      completedCount: 3,
      totalCount: 5,
    });

    expect(summary).toEqual({
      totalCount: 5,
      completedCount: 3,
      percent: 60,
      totalHours: 9.5,
      overSoftLimit: true,
    });
  });
});

describe('groupTasksByProject', () => {
  it('should group by project, sort groups by code and keep task order', () => {
    const groups = groupTasksByProject([
      makeTask({
        id: 't1',
        duration: 2,
        project: {
          id: 'proj-2',
          code: 'BT-TASK',
          name: 'ระบบจัดการงานประจำวัน',
          color: '#16a34a',
        },
      }),
      makeTask({ id: 't2', duration: 0.5 }),
      makeTask({ id: 't3', duration: 4 }),
    ]);

    expect(groups.map((g) => g.code)).toEqual(['BT-HRMS', 'BT-TASK']);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['t2', 't3']);
    expect(groups[0].totalHours).toBe(4.5);
    expect(groups[0].color).toBe('#28376E');
    expect(groups[1].tasks.map((t) => t.id)).toEqual(['t1']);
  });

  it('should fall back to a default label and color when project info is missing', () => {
    const [group] = groupTasksByProject([
      makeTask({
        id: 'x',
        project: { id: 'proj-unknown', code: '', name: '', color: '' },
      }),
    ]);

    expect(group.code).toBe(UNKNOWN_PROJECT_LABEL);
    expect(group.color).toBe(DEFAULT_PROJECT_COLOR);
  });
});

describe('isTaskClosed', () => {
  it('should treat completed and closed_without_work as closed (R9)', () => {
    expect(isTaskClosed({ status: 'completed' })).toBe(true);
    expect(isTaskClosed({ status: 'closed_without_work' })).toBe(true);
    expect(isTaskClosed({ status: 'active' })).toBe(false);
    expect(isTaskClosed({ status: 'pending' })).toBe(false);
  });
});

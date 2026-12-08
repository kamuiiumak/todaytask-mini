import { convertToParamMap } from '@angular/router';
import {
  buildMonthOptions,
  formatThaiMonthLabel,
  formatThaiShortDate,
  hasActiveFilters,
  parseTasksQuery,
} from './tasks-format';

describe('tasks-format helpers', () => {
  it('formatThaiShortDate should format yyyy-MM-dd to dd/MM/yy in Buddhist Era', () => {
    expect(formatThaiShortDate('2026-12-02')).toBe('02/12/69');
    expect(formatThaiShortDate('2026-01-05')).toBe('05/01/69');
    expect(formatThaiShortDate('invalid')).toBe('invalid');
  });

  it('formatThaiMonthLabel should format YYYY-MM to short Thai month + BE year', () => {
    expect(formatThaiMonthLabel('2026-12')).toBe('ธ.ค. 2569');
    expect(formatThaiMonthLabel('2026-01')).toBe('ม.ค. 2569');
  });

  it('buildMonthOptions should generate 13 months and include extra valid month from URL', () => {
    const options = buildMonthOptions('2026-12-02');
    expect(options).toHaveLength(13);
    expect(options[0]).toEqual({ value: '2027-01', label: 'ม.ค. 2570' });
    expect(options[1]).toEqual({ value: '2026-12', label: 'ธ.ค. 2569' });
    expect(options[12]).toEqual({ value: '2026-01', label: 'ม.ค. 2569' });

    const withExtra = buildMonthOptions('2026-12-02', '2025-05');
    expect(withExtra).toHaveLength(14);
    expect(withExtra[13]).toEqual({ value: '2025-05', label: 'พ.ค. 2568' });
  });

  it('parseTasksQuery should parse valid params and sanitize invalid ones', () => {
    const defaults = parseTasksQuery(convertToParamMap({}));
    expect(defaults).toEqual({
      q: '',
      month: '',
      status: '',
      projectId: '',
      sort: 'taskDate',
      order: 'desc',
      page: 1,
    });
    expect(hasActiveFilters(defaults)).toBe(false);

    const valid = parseTasksQuery(
      convertToParamMap({
        q: '  sprint ',
        month: '2026-12',
        status: 'pending',
        projectId: 'proj-2',
        sort: 'duration',
        order: 'asc',
        page: '2',
      }),
    );
    expect(valid).toEqual({
      q: 'sprint',
      month: '2026-12',
      status: 'pending',
      projectId: 'proj-2',
      sort: 'duration',
      order: 'asc',
      page: 2,
    });
    expect(hasActiveFilters(valid)).toBe(true);

    const sanitized = parseTasksQuery(
      convertToParamMap({
        month: '2026-13',
        status: 'unknown',
        sort: 'title',
        order: 'sideways',
        page: '-3',
      }),
    );
    expect(sanitized).toEqual(defaults);
  });
});

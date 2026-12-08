import { calculateTaskStatus } from './task-rules';

describe('calculateTaskStatus', () => {
  const today = '2026-12-02';

  it('should prioritize closed_without_work over completed and past taskDate (Priority 1)', () => {
    expect(
      calculateTaskStatus(
        {
          isClosedWithoutWork: true,
          isCompleted: true,
          status: 'completed',
          taskDate: '2026-11-30',
        },
        today,
      ),
    ).toBe('closed_without_work');

    expect(
      calculateTaskStatus(
        {
          status: 'closed_without_work',
          isCompleted: true,
          taskDate: '2026-11-30',
        },
        today,
      ),
    ).toBe('closed_without_work');
  });

  it('should prioritize completed over past taskDate (Priority 2)', () => {
    expect(
      calculateTaskStatus(
        {
          isCompleted: true,
          taskDate: '2026-12-01',
        },
        today,
      ),
    ).toBe('completed');

    expect(
      calculateTaskStatus(
        {
          status: 'completed',
          taskDate: '2026-11-28',
        },
        today,
      ),
    ).toBe('completed');
  });

  it('should return pending when taskDate is before today and not closed/completed (Priority 3)', () => {
    expect(
      calculateTaskStatus(
        {
          status: 'active',
          taskDate: '2026-12-01',
        },
        today,
      ),
    ).toBe('pending');
  });

  it('should return active when taskDate is today or in the future (Priority 4)', () => {
    expect(calculateTaskStatus({ taskDate: '2026-12-02' }, today)).toBe('active');
    expect(calculateTaskStatus({ status: 'pending', taskDate: '2026-12-03' }, today)).toBe(
      'active',
    );
  });
});
